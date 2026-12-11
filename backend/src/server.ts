import { env } from './config/env';
import { createApp } from './app';
import { closePool } from './db/pool';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`DocuGround backend listening on port ${env.PORT} (${env.NODE_ENV})`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}, shutting down DocuGround backend...`);
  server.close(async () => {
    try {
      await closePool();
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : 'Unknown pool close error';
      console.error('Error closing database pool:', detail);
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
