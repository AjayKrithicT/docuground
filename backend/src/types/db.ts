import type { UserDto } from './api';

export interface AuditRow {
  created_by: string | null;
  created_at: Date | string;
  modified_by: string | null;
  modified_at: Date | string;
  is_active: boolean;
}

export interface UserRow extends AuditRow {
  id: string;
  email: string;
  password_hash: string;
}

export interface UserWithPassword {
  user: UserDto;
  passwordHash: string;
}
