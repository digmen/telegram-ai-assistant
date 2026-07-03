/**
 * Central config, loaded once from environment / .env.
 * Mirrors the Python `config.py`.
 */
import "dotenv/config"; // loads variables from a `.env` file into process.env

function parseIds(raw: string): Set<number> {
  if (!raw.trim()) return new Set();
  return new Set(
    raw
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => Number(x)),
  );
}

// Fail fast at startup if a required secret is missing, instead of a
// confusing error deep inside an API call later.
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const config = {
  botToken: required("TELEGRAM_BOT_TOKEN"),
  // Demo mode runs the bot with a canned, offline assistant — no Anthropic key
  // needed. Handy for screenshots or trying the Telegram flow. Set DEMO=1.
  demo: process.env.DEMO === "1",
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  model: process.env.MODEL ?? "claude-sonnet-4-6",
  maxTokens: Number(process.env.MAX_TOKENS ?? "1024"),
  historyLimit: Number(process.env.HISTORY_LIMIT ?? "20"),
  dbPath: process.env.DB_PATH ?? "assistant.db",
  allowedUserIds: parseIds(process.env.ALLOWED_USER_IDS ?? ""),

  // Empty allow-list => open to all. Set ALLOWED_USER_IDS for a private bot.
  isAllowed(userId: number): boolean {
    return this.allowedUserIds.size === 0 || this.allowedUserIds.has(userId);
  },
};
