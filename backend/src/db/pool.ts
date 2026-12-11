import { Pool, type PoolConfig } from 'pg';
import { env } from '../config/env';

const LOCAL_DB_HOSTS = new Set(['localhost', 'db', '127.0.0.1']);

function buildPoolConfig(databaseUrl: string): PoolConfig {
  const parsedUrl = new URL(databaseUrl);
  const isLocalHost = LOCAL_DB_HOSTS.has(parsedUrl.hostname);

  return {
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocalHost ? false : { rejectUnauthorized: false },
  };
}

export const pool = new Pool(buildPoolConfig(env.DATABASE_URL));

pool.on('error', (err: Error) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

export async function checkDatabaseHealth(): Promise<void> {
  await pool.query('SELECT 1');
}

export async function closePool(): Promise<void> {
  await pool.end();
}
