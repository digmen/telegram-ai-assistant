/**
 * Tools Claude can call.
 *
 * To add a native tool: append a schema to TOOL_SCHEMAS and a handler to
 * HANDLERS under the same name. That's it — the loop in client.ts wires it
 * automatically.
 *
 * Mirrors the Python `tools.py`.
 */
import type Anthropic from "@anthropic-ai/sdk";

// --- Tool schemas exposed to Claude ---------------------------------------
export const TOOL_SCHEMAS: Anthropic.Tool[] = [
  {
    name: "get_current_time",
    description:
      "Get the current UTC date and time. Use when the user asks what time " +
      "or date it is, or needs a timestamp.",
    input_schema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "calculate",
    description:
      "Evaluate a simple arithmetic expression (+, -, *, /, parentheses). " +
      "Use for math instead of guessing.",
    input_schema: {
      type: "object",
      properties: {
        expression: { type: "string", description: "e.g. '2 * (3 + 4)'" },
      },
      required: ["expression"],
      additionalProperties: false,
    },
  },
];

type ToolArgs = Record<string, unknown>;
type Handler = (args: ToolArgs) => string;

// --- Handlers -------------------------------------------------------------
function getCurrentTime(_: ToolArgs): string {
  // toISOString() is already UTC: "2026-07-03T22:15:30.000Z"
  return new Date().toISOString().slice(0, 19).replace("T", " ") + " UTC";
}

function calculate(args: ToolArgs): string {
  const expr = String(args.expression ?? "");
  // Whitelist characters — never eval arbitrary input from an LLM. With only
  // digits, operators and parentheses allowed, no identifier or function call
  // can be smuggled in.
  const allowed = /^[-+*/().\d\s]*$/;
  if (!allowed.test(expr)) {
    return "Error: expression contains disallowed characters.";
  }
  try {
    // Safe given the whitelist above: no names, no calls are expressible.
    const result = Function(`"use strict"; return (${expr});`)();
    return String(result);
  } catch (e) {
    return `Error: ${e}`;
  }
}

const HANDLERS: Record<string, Handler> = {
  get_current_time: getCurrentTime,
  calculate,
};

export function runTool(name: string, args: ToolArgs): string {
  const handler = HANDLERS[name];
  if (!handler) return `Error: unknown tool '${name}'.`;
  return handler(args);
}
