import { ABSTENTION_MESSAGE } from '../constants/rag';
import { pool } from '../db/pool';
import type { ChatMessageDto, ChatRole, CitationDto } from '../types/api';
import type { AuditRow } from '../types/db';

interface ChatMessageRow extends AuditRow {
  id: string;
  user_id: string;
  role: ChatRole;
  content: string;
  citations: CitationDto[] | string;
}

export interface InsertChatMessageInput {
  role: ChatRole;
  content: string;
  citations: CitationDto[];
  abstained?: boolean;
}

function toIsoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function parseCitations(raw: CitationDto[] | string): CitationDto[] {
  if (Array.isArray(raw)) {
    return raw;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CitationDto[]) : [];
  } catch {
    return [];
  }
}

function mapChatRowToDto(row: ChatMessageRow, explicitAbstained?: boolean): ChatMessageDto {
  const citations = parseCitations(row.citations);
  const abstained =
    explicitAbstained ??
    (row.role === 'assistant' && citations.length === 0 && row.content === ABSTENTION_MESSAGE);

  return {
    id: row.id,
    role: row.role,
    content: row.content,
    citations,
    abstained,
    createdBy: row.created_by,
    createdAt: toIsoTimestamp(row.created_at),
    modifiedBy: row.modified_by,
    modifiedAt: toIsoTimestamp(row.modified_at),
    isActive: row.is_active,
  };
}

const CHAT_SELECT_COLUMNS = `
  id,
  user_id,
  role,
  content,
  citations,
  created_by,
  created_at,
  modified_by,
  modified_at,
  is_active
`;

export async function listChatMessages(userId: string): Promise<ChatMessageDto[]> {
  const result = await pool.query<ChatMessageRow>(
    `SELECT ${CHAT_SELECT_COLUMNS}
     FROM chat_messages
     WHERE user_id = $1 AND is_active = TRUE
     ORDER BY created_at ASC, id ASC`,
    [userId],
  );

  return result.rows.map((row) => mapChatRowToDto(row));
}

export async function insertChatMessage(
  userId: string,
  input: InsertChatMessageInput,
): Promise<ChatMessageDto> {
  const result = await pool.query<ChatMessageRow>(
    `INSERT INTO chat_messages (user_id, role, content, citations, created_by, modified_by)
     VALUES ($1, $2, $3, $4::jsonb, $1, $1)
     RETURNING ${CHAT_SELECT_COLUMNS}`,
    [userId, input.role, input.content, JSON.stringify(input.citations)],
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error('Failed to persist chat message.');
  }

  return mapChatRowToDto(row, input.abstained);
}

export async function clearChatMessages(userId: string): Promise<void> {
  await pool.query(
    `DELETE FROM chat_messages
     WHERE user_id = $1`,
    [userId],
  );
}
