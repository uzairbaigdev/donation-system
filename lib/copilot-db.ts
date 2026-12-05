import "server-only";

import { randomUUID } from "node:crypto";
import { getDatabasePool } from "@/lib/db";
import type { UserSession } from "@/lib/session";

export type CopilotMessage = {
  id: string;
  role: "user" | "assistant";
  parts: [{ type: "text"; text: string }];
};

export type ChatThread = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};

function toCopilotMessage(row: { message_id: string; role: "user" | "assistant"; content: string }): CopilotMessage {
  return {
    id: row.message_id,
    role: row.role,
    parts: [{ type: "text", text: row.content }],
  };
}

export async function ensureChatThread(session: UserSession, requestedId?: string, title?: string) {
  const existing = await getDatabasePool().query<{ thread_id: string; title: string }>(
    `SELECT thread_id, title
     FROM chat_threads
     WHERE team_id = $1
     ORDER BY updated_at DESC
     LIMIT 1`,
    [session.userId],
  );
  if (existing.rows[0]) return existing.rows[0];

  const threadId = requestedId?.trim() || `thread-${randomUUID()}`;
  const result = await getDatabasePool().query<{ thread_id: string; title: string }>(
    `INSERT INTO chat_threads (thread_id, team_id, title)
     VALUES ($1, $2, $3)
     ON CONFLICT (thread_id) DO UPDATE
     SET updated_at = CURRENT_TIMESTAMP
     WHERE chat_threads.team_id = EXCLUDED.team_id
     RETURNING thread_id, title`,
    [threadId, session.userId, title?.trim().slice(0, 160) || "New analysis"],
  );
  if (!result.rows[0]) throw new Error("This chat does not belong to the signed-in account.");
  return result.rows[0];
}

export async function listChatThreads(session: UserSession): Promise<ChatThread[]> {
  const result = await getDatabasePool().query<{
    thread_id: string; title: string; created_at: Date; updated_at: Date;
  }>(
    `SELECT thread_id, title, created_at, updated_at
     FROM chat_threads
     WHERE team_id = $1
     ORDER BY updated_at DESC
     LIMIT 1`,
    [session.userId],
  );
  return result.rows.map((row) => ({
    id: row.thread_id,
    title: row.title,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }));
}

export async function loadCurrentChatPage(session: UserSession): Promise<{
  threadId: string | null;
  messages: CopilotMessage[];
  hasMore: boolean;
}> {
  const result = await getDatabasePool().query<{
    thread_id: string;
    message_id: string | null;
    role: "user" | "assistant" | null;
    content: string | null;
  }>(
    `WITH active_thread AS (
       SELECT thread_id
       FROM chat_threads
       WHERE team_id = $1
       ORDER BY updated_at DESC
       LIMIT 1
     ), recent_messages AS (
       SELECT message_id, thread_id, role, content, created_at
       FROM chat_messages
       WHERE thread_id = (SELECT thread_id FROM active_thread) AND team_id = $1
       ORDER BY created_at DESC, message_id DESC
       LIMIT 11
     )
     SELECT active_thread.thread_id, recent_messages.message_id, recent_messages.role, recent_messages.content
     FROM active_thread
     LEFT JOIN recent_messages ON recent_messages.thread_id = active_thread.thread_id
     ORDER BY recent_messages.created_at ASC, recent_messages.message_id ASC`,
    [session.userId],
  );
  const threadId = result.rows[0]?.thread_id ?? null;
  const rows = result.rows.filter((row) => row.message_id !== null);
  const hasMore = rows.length > 10;
  const messages = (hasMore ? rows.slice(-10) : rows).map((row) => toCopilotMessage({
    message_id: row.message_id!,
    role: row.role!,
    content: row.content!,
  }));
  return { threadId, messages, hasMore };
}

export async function loadChatMessages(
  session: UserSession,
  threadId: string,
  options: { beforeMessageId?: string; limit?: number } = {},
): Promise<{ messages: CopilotMessage[]; hasMore: boolean }> {
  const limit = Math.max(1, Math.min(options.limit ?? 10, 10));
  const result = await getDatabasePool().query<{
    message_id: string; role: "user" | "assistant"; content: string;
  }>(
    `SELECT message_id, role, content
     FROM chat_messages
     WHERE thread_id = $1 AND team_id = $2
       AND ($3::VARCHAR IS NULL OR (created_at, message_id) < (
         SELECT created_at, message_id
         FROM chat_messages
         WHERE message_id = $3 AND thread_id = $1 AND team_id = $2
       ))
     ORDER BY created_at DESC, message_id DESC
     LIMIT $4`,
    [threadId, session.userId, options.beforeMessageId ?? null, limit + 1],
  );
  const hasMore = result.rows.length > limit;
  const messages = result.rows.slice(0, limit).reverse().map(toCopilotMessage);
  return { messages, hasMore };
}

export async function saveChatMessage(input: {
  session: UserSession;
  threadId: string;
  role: "user" | "assistant";
  content: string;
}) {
  const content = input.content.trim();
  if (!content) return;
  await getDatabasePool().query(
    `INSERT INTO chat_messages (message_id, thread_id, team_id, role, content)
     SELECT $1, thread_id, team_id, $3, $4
     FROM chat_threads
     WHERE thread_id = $2 AND team_id = $5`,
    [
      `message-${randomUUID()}`,
      input.threadId,
      input.role,
      content.slice(0, 30_000),
      input.session.userId,
    ],
  );
  await getDatabasePool().query(
    `UPDATE chat_threads
      SET updated_at = CURRENT_TIMESTAMP,
         title = CASE WHEN title = 'New analysis' AND $2 = 'user'
           THEN LEFT($1, 160) ELSE title END
     WHERE thread_id = $3 AND team_id = $4`,
    [content, input.role, input.threadId, input.session.userId],
  );
}

export function extractTextFromMessage(message: unknown): string {
  if (!message || typeof message !== "object") return "";
  const parts = "parts" in message && Array.isArray(message.parts) ? message.parts : [];
  return parts
    .map((part) => part && typeof part === "object" && "text" in part && typeof part.text === "string" ? part.text : "")
    .join("\n")
    .trim();
}
