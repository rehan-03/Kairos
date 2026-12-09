import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

if (process.env.VERCEL_ENV === 'production') {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in the Vercel Production environment.');
  if ((process.env.AUTH_SECRET?.length ?? 0) < 32) throw new Error('Set a production AUTH_SECRET of at least 32 characters.');

  const require = createRequire(import.meta.url);
  const prisma = require.resolve('prisma/build/index.js');
  const migrations = ['20261208090000_workspace_schema', '20261209090000_whatsapp_delivery'];
  const upgrades = migrations.map((name) => readFileSync(new URL(`../prisma/migrations/${name}/migration.sql`, import.meta.url), 'utf8'));

  // The existing Vercel database was initialized using db push. Apply only
  // these additive, repeatable upgrades and leave its migration history intact.
  const sql = ['BEGIN;', 'SET LOCAL lock_timeout = \'10s\';', 'SELECT pg_advisory_xact_lock(984112661);', ...upgrades, 'COMMIT;'].join('\n');
  execFileSync(process.execPath, [prisma, 'db', 'execute', '--stdin', '--schema', 'prisma/schema.prisma'], {
    input: sql,
    stdio: ['pipe', 'inherit', 'inherit'],
    timeout: 120_000,
  });
}
