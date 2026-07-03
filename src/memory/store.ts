/**
 * Per-chat conversation memory backed by SQLite.
 *
 * Keeps the last N turns so Claude answers with context instead of statelessly.
 * Uses better-sqlite3, whose calls are synchronous — fast and simple here. For
 * higher throughput, swap to a Postgres client — the interface stays the same.
 *
 * Mirrors the Python `store.py`.
 */
import Database from "better-sqlite3";
import type Anthropic from "@anthropic-ai/sdk";

// One conversation turn, shaped exactly like the Anthropic Messages API expects.
// `content` is a plain string for a user's text, or an array of content blocks
// (text / tool_use / tool_result) for assistant and tool turns.
export type Turn = Anthropic.MessageParam;

interface Row {
  role: string;
  content: string;
}

export class MemoryStore {
  private db: Database.Database;

  constructor(dbPath: string) {
    this.db = new Database(dbPath);
    this.initDb();
  }

  private initDb(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id       INTEGER PRIMARY KEY AUTOINCREMENT,
        chat_id  INTEGER NOT NULL,
        role     TEXT    NOT NULL,   -- 'user' | 'assistant'
        content  TEXT    NOT NULL,   -- JSON: string or content blocks
        ts       DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    this.db.exec(
      "CREATE INDEX IF NOT EXISTS idx_chat_ts ON messages(chat_id, id)",
    );
  }

  add(chatId: number, role: Turn["role"], content: Turn["content"]): void {
    this.db
      .prepare("INSERT INTO messages (chat_id, role, content) VALUES (?, ?, ?)")
      .run(chatId, role, JSON.stringify(content));
  }

  /** Return the last `limit` messages as Anthropic-shaped turns. */
  history(chatId: number, limit: number): Turn[] {
    const rows = this.db
      .prepare(
        "SELECT role, content FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT ?",
      )
      .all(chatId, limit) as Row[];

    rows.reverse(); // DB gave us newest-first; the API wants oldest-first
    const turns: Turn[] = rows.map((r) => ({
      role: r.role as Turn["role"],
      content: JSON.parse(r.content) as Turn["content"],
    }));

    // The window may begin mid-tool-exchange (an assistant `tool_use` turn, or
    // its `tool_result`). The Messages API requires the first message to be a
    // real user turn and every `tool_use` to be paired with its `tool_result`,
    // so drop leading turns until the first genuine user message (its content
    // is a plain string; tool_result turns carry an array instead).
    const start = turns.findIndex(
      (t) => t.role === "user" && typeof t.content === "string",
    );
    return start <= 0 ? turns : turns.slice(start);
  }

  clear(chatId: number): void {
    this.db.prepare("DELETE FROM messages WHERE chat_id = ?").run(chatId);
  }
}
