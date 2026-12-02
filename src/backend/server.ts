import { buildApp } from './app.ts';
import { config } from './lib/config.ts';
import { assertRowSecurity, db } from './lib/db.ts';

await assertRowSecurity();   // never serve with tenant isolation switched off
const app = await buildApp();

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    app.log.info(`${sig} received, shutting down`);
    await app.close();
    await db.destroy();
    process.exit(0);
  });
}

await app.listen({ port: config.port, host: config.host });
