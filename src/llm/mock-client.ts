/**
 * Offline stand-in for LLMClient.
 *
 * Lets you run the bot end-to-end with ONLY a Telegram token — no Anthropic
 * key required — e.g. to capture screenshots or try the Telegram UX. It routes
 * to the real local tools (time, calculator) with simple keyword matching, so
 * the tool output you see is genuine. Enable with DEMO=1.
 *
 * This is not the real assistant: it does no LLM reasoning. Connect an
 * Anthropic API key (leave DEMO unset) for actual Claude replies.
 */
import type { Turn } from "../memory/store.js";
import type { Assistant, ReplyResult } from "./client.js";
import { runTool } from "./tools.js";

export class MockLLMClient implements Assistant {
  async reply(history: Turn[]): Promise<ReplyResult> {
    // Find the latest real user message (a plain-string turn).
    const lastUser = [...history]
      .reverse()
      .find((t) => t.role === "user" && typeof t.content === "string");
    const text = ((lastUser?.content as string | undefined) ?? "").trim();
    const lower = text.toLowerCase();

    let answer: string;

    if (/\d\s*[-+*/]/.test(text)) {
      // Looks like arithmetic → run the real calculator tool.
      const expr = (text.match(/[-+*/().\d\s]+/g) ?? [])
        .sort((a, b) => b.length - a.length)[0]
        ?.trim();
      answer = expr
        ? `${expr} = ${runTool("calculate", { expression: expr })}`
        : "I couldn't parse that expression.";
    } else if (/(time|date|врем|дат|час)/.test(lower)) {
      answer = `It's currently ${runTool("get_current_time", {})}.`;
    } else if (/(^hi\b|hello|прив|здравств|start)/.test(lower)) {
      answer =
        "Hi! I'm your AI assistant (demo mode). Try asking the time, " +
        'or some math like "2 * (3 + 4)".';
    } else {
      answer =
        `You said: "${text}".\n` +
        "(Demo mode — connect an Anthropic API key for full Claude replies.)";
    }

    const assistantTurn: Turn = { role: "assistant", content: answer };
    return { text: answer, newTurns: [assistantTurn] };
  }
}
