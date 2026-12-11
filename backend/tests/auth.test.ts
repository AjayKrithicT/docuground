import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app';
import { AUTH_COOKIE_NAME } from '../src/constants/auth';
import { ERROR_CODES } from '../src/constants/errors';
import { closePool, pool } from '../src/db/pool';
import type { ApiErrorResponse, ApiSuccessResponse, UserDto } from '../src/types/api';

interface DbUserAuditRow {
  id: string;
  email: string;
  created_by: string | null;
  modified_by: string | null;
  is_active: boolean;
}

function extractSessionCookieHeader(response: Response): string {
  const setCookies = response.headers.getSetCookie();
  const authCookie = setCookies.find((cookie) => cookie.startsWith(`${AUTH_COOKIE_NAME}=`));
  assert.ok(authCookie, `Expected Set-Cookie header for ${AUTH_COOKIE_NAME}`);
  const cookiePair = authCookie.split(';')[0];
  assert.ok(cookiePair, 'Expected cookie name=value segment');
  return cookiePair;
}

describe('Auth & Session Lifecycle Integration Tests', () => {
  let server: Server;
  let baseUrl = '';
  const createdUserIds: string[] = [];

  const testRunId = randomUUID().slice(0, 8);
  const primaryEmail = `auth-test-${testRunId}-a@example.com`;
  const secondaryEmail = `auth-test-${testRunId}-b@example.com`;
  const validPassword = 'CorrectHorseBattery99!';

  let primaryCookie = '';
  let primaryUserId = '';

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    try {
      if (createdUserIds.length > 0) {
        await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
      }
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });
      await closePool();
    }
  });

  it('rejects unauthenticated requests to GET /api/auth/me with 401', async () => {
    const response = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(response.status, 401);

    const body = (await response.json()) as ApiErrorResponse;
    assert.equal(body.error.code, ERROR_CODES.UNAUTHORIZED);
  });

  it('rejects invalid registration payload with 400', async () => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: 'short' }),
    });
    assert.equal(response.status, 400);

    const body = (await response.json()) as ApiErrorResponse;
    assert.equal(body.error.code, ERROR_CODES.VALIDATION_ERROR);
  });

  it('registers a user (201), sets HttpOnly cookie, and persists audit columns', async () => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: primaryEmail, password: validPassword }),
    });
    assert.equal(response.status, 201);

    const setCookies = response.headers.getSetCookie();
    const rawCookie = setCookies.find((cookie) => cookie.startsWith(`${AUTH_COOKIE_NAME}=`));
    assert.ok(rawCookie, 'Expected auth Set-Cookie header');
    assert.match(rawCookie, /HttpOnly/i);
    assert.match(rawCookie, /SameSite=Lax/i);

    primaryCookie = extractSessionCookieHeader(response);

    const body = (await response.json()) as ApiSuccessResponse<UserDto>;
    assert.equal(body.data.email, primaryEmail.toLowerCase());
    assert.ok(body.data.id);
    assert.equal(body.data.createdBy, body.data.id);
    assert.equal(body.data.modifiedBy, body.data.id);
    assert.equal(body.data.isActive, true);
    assert.equal('passwordHash' in body.data, false);
    assert.equal('password_hash' in body.data, false);

    primaryUserId = body.data.id;
    createdUserIds.push(primaryUserId);

    const dbCheck = await pool.query<DbUserAuditRow>(
      'SELECT id, email, created_by, modified_by, is_active FROM users WHERE id = $1',
      [primaryUserId],
    );
    const dbRow = dbCheck.rows[0];
    assert.ok(dbRow, 'Expected user row in PostgreSQL');
    assert.equal(dbRow.created_by, primaryUserId);
    assert.equal(dbRow.modified_by, primaryUserId);
    assert.equal(dbRow.is_active, true);
  });

  it('rejects duplicate email registration with 409', async () => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: primaryEmail.toUpperCase(), password: validPassword }),
    });
    assert.equal(response.status, 409);

    const body = (await response.json()) as ApiErrorResponse;
    assert.equal(body.error.code, ERROR_CODES.EMAIL_ALREADY_EXISTS);
  });

  it('rejects invalid password on login with 401', async () => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: primaryEmail, password: 'WrongPassword123!' }),
    });
    assert.equal(response.status, 401);

    const body = (await response.json()) as ApiErrorResponse;
    assert.equal(body.error.code, ERROR_CODES.INVALID_CREDENTIALS);
  });

  it('returns authenticated user profile on GET /api/auth/me (200) isolated per session', async () => {
    const meResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: primaryCookie },
    });
    assert.equal(meResponse.status, 200);

    const meBody = (await meResponse.json()) as ApiSuccessResponse<UserDto>;
    assert.equal(meBody.data.id, primaryUserId);
    assert.equal(meBody.data.email, primaryEmail.toLowerCase());

    const secondRegister = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: secondaryEmail, password: validPassword }),
    });
    assert.equal(secondRegister.status, 201);
    const secondBody = (await secondRegister.json()) as ApiSuccessResponse<UserDto>;
    createdUserIds.push(secondBody.data.id);
    const secondCookie = extractSessionCookieHeader(secondRegister);

    const secondMeResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: secondCookie },
    });
    assert.equal(secondMeResponse.status, 200);
    const secondMeBody = (await secondMeResponse.json()) as ApiSuccessResponse<UserDto>;
    assert.equal(secondMeBody.data.id, secondBody.data.id);
    assert.notEqual(secondMeBody.data.id, primaryUserId);
  });

  it('logs out (204) and rejects tampered or missing cookies with 401', async () => {
    const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: primaryCookie },
    });
    assert.equal(logoutResponse.status, 204);

    const clearedSetCookies = logoutResponse.headers.getSetCookie();
    const clearedAuthCookie = clearedSetCookies.find((cookie) =>
      cookie.startsWith(`${AUTH_COOKIE_NAME}=`),
    );
    assert.ok(clearedAuthCookie, 'Expected Set-Cookie header clearing auth cookie');
    assert.match(clearedAuthCookie, new RegExp(`^${AUTH_COOKIE_NAME}=;`));

    const postLogoutMe = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(postLogoutMe.status, 401);

    const tamperedMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=invalid.jwt.token` },
    });
    assert.equal(tamperedMe.status, 401);
  });

  it('logs back in with valid credentials (200)', async () => {
    const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: primaryEmail, password: validPassword }),
    });
    assert.equal(loginResponse.status, 200);

    const freshCookie = extractSessionCookieHeader(loginResponse);
    const meResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: freshCookie },
    });
    assert.equal(meResponse.status, 200);
    const meBody = (await meResponse.json()) as ApiSuccessResponse<UserDto>;
    assert.equal(meBody.data.id, primaryUserId);
  });
});
