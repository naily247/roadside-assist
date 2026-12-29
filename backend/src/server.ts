import { app } from './app.js';
import { env } from './config/env.js';
import { db } from './lib/db.js';
await db.$connect();
const server = app.listen(env.PORT, '127.0.0.1', () =>
  console.log(`Roadside API listening on http://127.0.0.1:${env.PORT}`),
);
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    server.close(() => {
      void db.$disconnect().finally(() => process.exit(0));
    });
  });
