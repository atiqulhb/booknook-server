import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeDatabase, connectToDatabase } from './db/mongo.js';

async function start() {
  await connectToDatabase();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`BookNook API listening on http://localhost:${env.PORT}`);
  });

  let shuttingDown = false;

  const shutdown = (signal: string) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    console.log(`Received ${signal}. Shutting down...`);

    server.close(() => {
      void closeDatabase().finally(() => process.exit(0));
    });

    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((error) => {
  console.error('Failed to start BookNook API:', error);
  process.exit(1);
});
