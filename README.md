# AI Assistant Telegram Bot — Memory + Tool-Calling (Claude, TypeScript)

![Node](https://img.shields.io/badge/Node-%3E%3D20-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![grammY](https://img.shields.io/badge/grammY-Telegram-009E60)
![Claude](https://img.shields.io/badge/Claude-Anthropic-D97757)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

A production-shaped Telegram bot that answers with **conversation memory** and
**tool-calling** via the Claude API. This is the TypeScript/Node port of the
Python version — same behaviour, same architecture.

## Demo

<!-- Record a short GIF (e.g. with ScreenToGif / Kap), drop it in docs/demo.gif,
     and uncomment the line below. A 5–10s clip of a chat + a tool call sells it. -->
<!-- ![Demo](docs/demo.gif) -->

_A short demo clip will go here._

It ships with the three things clients ask for first:

- **Owner-only access** — the bot replies only to whitelisted Telegram IDs.
- **Conversation memory** — past turns are stored per chat and fed back as
  context, so replies are coherent instead of stateless.
- **Tool-calling loop** — Claude decides when to call a tool; the app runs it and
  feeds the result back. Adding a new capability = one schema + one function.

---

## Architecture

```
Telegram ─▶ bot.ts ─▶ MemoryStore (SQLite)   # load last N turns
                │
                └─▶ LLMClient ─▶ Claude API   # tool-use loop
                         │
                         └─▶ tools.ts          # run tool, feed result back
```

- `src/bot.ts` — grammY entry point; owner filter, `/reset`, `/whoami`, typing status.
- `src/llm/client.ts` — Claude wrapper with a full tool-use loop (multi-round).
- `src/llm/tools.ts` — native tool schemas + handlers (extend here).
- `src/memory/store.ts` — per-chat history in SQLite (`better-sqlite3`).
- `src/config.ts` — all settings from `.env`, no hardcoded secrets.

## Adding a tool

```ts
// src/llm/tools.ts
TOOL_SCHEMAS.push({
  name: "get_weather",
  description: "Get current weather for a city.",
  input_schema: {
    type: "object",
    properties: { city: { type: "string" } },
    required: ["city"],
    additionalProperties: false,
  },
});

// then register a handler under the same name in HANDLERS:
//   get_weather: (args) => `Weather in ${args.city}: ...`
```

The loop in `client.ts` picks it up automatically — no other changes.

## Setup

```bash
npm install
cp .env.example .env        # fill in TELEGRAM_BOT_TOKEN, ANTHROPIC_API_KEY, ALLOWED_USER_IDS
npm run dev                 # runs with tsx (no build step), auto-reload
```

Get your Telegram ID from [@userinfobot](https://t.me/userinfobot), put it in
`ALLOWED_USER_IDS` to lock the bot to yourself.

### Try it without an Anthropic key (demo mode)

Only have a Telegram token? Run the bot in **demo mode** — a canned offline
assistant with no Claude key required. The built-in tools (current time,
calculator) still run for real, so it's a genuine end-to-end Telegram chat:

```bash
# .env just needs TELEGRAM_BOT_TOKEN
DEMO=1 npm run dev
```

Then message the bot `hi`, `what time is it?`, or `2 * (3 + 4)`. Connect an
`ANTHROPIC_API_KEY` (and leave `DEMO` unset) for full Claude replies.

For production:

```bash
npm run build               # compile TypeScript -> dist/
npm run start:prod          # node dist/bot.js
```

## Deploy (always-on)

```bash
sudo cp ai-assistant-bot.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ai-assistant-bot
journalctl -u ai-assistant-bot -f     # live logs
```

## Stack

Node · TypeScript · grammY (Telegram) · Anthropic SDK (Claude, tool use) · SQLite (better-sqlite3) · systemd

## License

MIT — see [LICENSE](LICENSE).

## Notes

- Model is configurable in `.env` (`claude-sonnet-4-6` default; `claude-opus-4-8`
  for the strongest, `claude-haiku-4-5` for cheaper/faster).
- Tool inputs from the model are treated as untrusted (see the whitelisted
  `calculate` handler) — never evaluate raw model output.
