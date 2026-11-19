// Minimal forward-only SQL migration runner. Usage: node --env-file=.env scripts/migrate.ts
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../../db/migrations');
const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error('MIGRATION_DATABASE_URL is required');

// Create the target database if it does not exist yet.
const target = new URL(url);
const dbName = target.pathname.slice(1);
const admin = new URL(url);
admin.pathname = '/postgres';
const adminClient = new pg.Client({ connectionString: admin.toString() });
await adminClient.connect();
const exists = await adminClient.query('select 1 from pg_database where datname = $1', [dbName]);
if (exists.rowCount === 0) await adminClient.query(`create database "${dbName.replace(/"/g, '')}"`);
await adminClient.end();

const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query(`create table if not exists schema_migrations (
  name text primary key, applied_at timestamptz not null default now())`);
const done = new Set((await client.query('select name from schema_migrations')).rows.map((r) => r.name));

for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  if (done.has(file)) continue;
  console.log(`applying ${file}`);
  await client.query('begin');
  try {
    await client.query(readFileSync(join(dir, file), 'utf8'));
    await client.query('insert into schema_migrations (name) values ($1)', [file]);
    await client.query('commit');
  } catch (err) {
    await client.query('rollback');
    throw err;
  }
}

const pw = process.env.APP_DB_PASSWORD;
if (pw) await client.query(`alter role pos_app password '${pw.replace(/'/g, "''")}'`);
await client.end();
console.log('migrations up to date');
