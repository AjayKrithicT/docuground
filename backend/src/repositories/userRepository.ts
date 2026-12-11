import { randomUUID } from 'node:crypto';
import { pool } from '../db/pool';
import type { UserDto } from '../types/api';
import type { UserRow, UserWithPassword } from '../types/db';

const USER_SELECT_COLUMNS = `
  id,
  email,
  password_hash,
  created_by,
  created_at,
  modified_by,
  modified_at,
  is_active
`;

function toIsoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function mapUserRowToDto(row: UserRow): UserDto {
  return {
    id: row.id,
    email: row.email,
    createdBy: row.created_by,
    createdAt: toIsoTimestamp(row.created_at),
    modifiedBy: row.modified_by,
    modifiedAt: toIsoTimestamp(row.modified_at),
    isActive: row.is_active,
  };
}

export async function findUserById(userId: string): Promise<UserDto | null> {
  const result = await pool.query<UserRow>(
    `SELECT ${USER_SELECT_COLUMNS}
     FROM users
     WHERE id = $1 AND is_active = TRUE
     LIMIT 1`,
    [userId],
  );

  const row = result.rows[0];
  return row ? mapUserRowToDto(row) : null;
}

export async function findUserByEmail(email: string): Promise<UserWithPassword | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const result = await pool.query<UserRow>(
    `SELECT ${USER_SELECT_COLUMNS}
     FROM users
     WHERE email = $1 AND is_active = TRUE
     LIMIT 1`,
    [normalizedEmail],
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  return {
    user: mapUserRowToDto(row),
    passwordHash: row.password_hash,
  };
}

export async function createUser(email: string, passwordHash: string): Promise<UserDto> {
  const userId = randomUUID();
  const normalizedEmail = email.trim().toLowerCase();

  const result = await pool.query<UserRow>(
    `INSERT INTO users (id, email, password_hash, created_by, modified_by)
     VALUES ($1, $2, $3, $1, $1)
     RETURNING ${USER_SELECT_COLUMNS}`,
    [userId, normalizedEmail, passwordHash],
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error('Failed to create user record.');
  }

  return mapUserRowToDto(row);
}
