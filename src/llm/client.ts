/**
 * Anthropic client with a full tool-use loop.
 *
 * Flow per user message:
 *   1. Send conversation + tool schemas to Claude.
 *   2. If Claude returns tool_use blocks, run the handlers, feed tool_results back.
 *   3. Repeat until Claude stops requesting tools, then return final text.
 *
 * This is the core pattern behind every "AI agent" job: the model decides which
 * tool to call, your code executes it, the result goes back in. Memory is
 * handled by the caller (bot.ts) so this class stays stateless and testable.
 *
 * Mirrors the Python `client.py`.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { Turn } from "../memory/store.js";
import { TOOL_SCHEMAS, runTool } from "./tools.js";

const SYSTEM_PROMPT =
  "You are a helpful personal assistant operating inside a Telegram chat. " +
  "Be concise and direct. Use tools when they give a more accurate answer " +
  "than reasoning alone. Format replies in plain text suitable for Telegram.";

export interface ReplyResult {
  text: string;
  newTurns: Turn[];
}

// Shared shape so bot.ts can hold either the real client or the demo one.
export interface Assistant {
  reply(history: Turn[]): Promise<ReplyResult>;
}

export class LLMClient implements Assistant {
  private client: Anthropic;

  constructor(
    apiKey: string,
    private model: string,
    private maxTokens: number,
  ) {
    this.client = new Anthropic({ apiKey });
  }

  /**
   * Run the tool loop.
   *
   * Returns { text, newTurns } where newTurns are the assistant/tool messages
   * produced this round, so the caller can persist them to memory.
   */
  async reply(history: Turn[]): Promise<ReplyResult> {
    const messages: Anthropic.MessageParam[] = [...history];
    const newTurns: Turn[] = [];

    while (true) {
      const resp = await this.client.messages.create({
        model: this.model,
        max_tokens: this.maxTokens,
        system: SYSTEM_PROMPT,
        tools: TOOL_SCHEMAS,
        messages,
      });

      // Store the assistant's content blocks verbatim so they can be replayed
      // back into the Messages API (and saved to memory as JSON).
      const assistantMsg: Anthropic.MessageParam = {
        role: "assistant",
        content: resp.content as Anthropic.ContentBlockParam[],
      };
      messages.push(assistantMsg);
      newTurns.push(assistantMsg);

      if (resp.stop_reason !== "tool_use") {
        const text = resp.content
          .filter((b): b is Anthropic.TextBlock => b.type === "text")
          .map((b) => b.text)
          .join("");
        return { text: text.trim() || "(no text response)", newTurns };
      }

      // Execute every requested tool and collect results.
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      for (const block of resp.content) {
        if (block.type === "tool_use") {
          const output = runTool(
            block.name,
            block.input as Record<string, unknown>,
          );
          toolResults.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: output,
          });
        }
      }

      const toolMsg: Anthropic.MessageParam = {
        role: "user",
        content: toolResults,
      };
      messages.push(toolMsg);
      newTurns.push(toolMsg);
    }
  }
}
