/**
 * Telegram bot entry point (grammY).
 *
 * Owner filter, /reset, /whoami, typing status, then the memory + tool-use
 * loop. Mirrors the Python `bot.py` — but the LLM call is naturally async in
 * Node, so there's no thread-offloading to worry about.
 */
import { Bot } from "grammy";
import { config } from "./config.js";
import { LLMClient, type Assistant } from "./llm/client.js";
import { MockLLMClient } from "./llm/mock-client.js";
import { MemoryStore } from "./memory/store.js";

if (!config.demo && !config.anthropicApiKey) {
  throw new Error(
    "Missing ANTHROPIC_API_KEY (or set DEMO=1 to run without a Claude key).",
  );
}

const memory = new MemoryStore(config.dbPath);
const llm: Assistant = config.demo
  ? new MockLLMClient()
  : new LLMClient(config.anthropicApiKey, config.model, config.maxTokens);
const bot = new Bot(config.botToken);

bot.command("start", async (ctx) => {
  if (!config.isAllowed(ctx.from!.id)) return;
  await ctx.reply(
    "Hi — I'm your AI assistant with memory. Just talk to me.\n" +
      "/reset — forget this chat's history\n" +
      "/whoami — show your Telegram id",
  );
});

bot.command("whoami", async (ctx) => {
  await ctx.reply(`Your Telegram id: ${ctx.from!.id}`);
});

bot.command("reset", async (ctx) => {
  if (!config.isAllowed(ctx.from!.id)) return;
  memory.clear(ctx.chat.id);
  await ctx.reply("Done — history cleared.");
});

bot.on("message:text", async (ctx) => {
  // Owner-only filter: the #1 fix real clients ask for.
  const userId = ctx.from.id;
  if (!config.isAllowed(userId)) {
    console.log(`Ignored message from unauthorized user ${userId}`);
    return;
  }

  const chatId = ctx.chat.id;
  memory.add(chatId, "user", ctx.message.text);

  await ctx.replyWithChatAction("typing");
  const history = memory.history(chatId, config.historyLimit);

  try {
    const { text, newTurns } = await llm.reply(history);
    for (const turn of newTurns) {
      memory.add(chatId, turn.role, turn.content);
    }
    await ctx.reply(text);
  } catch (e) {
    console.error("LLM error", e);
    await ctx.reply(`Something went wrong: ${e}`);
  }
});

console.log(
  `Starting bot (${config.demo ? "DEMO mode" : `model=${config.model}`}, allow-list=${
    config.allowedUserIds.size ? [...config.allowedUserIds].join(",") : "OPEN"
  })`,
);
bot.start();
