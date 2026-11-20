// Create (or reset the password of) a SwiftHisab platform admin. The first admin has to come from here; after that admins are managed by SQL/CLI.
//   npm run admin:create -w @pos/backend -- <email> "<name>" <password (10+ chars)>
import pg from 'pg';
import { uuidv7 } from '@pos/shared';
import { hashSecret } from '../lib/password.ts';

const [email, name, password] = process.argv.slice(2);
if (!email?.includes('@') || !name || !password || password.length < 10) {
  console.error('usage: admin-create <email> "<name>" <password, at least 10 characters>');
  process.exit(1);
}
const db = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
await db.connect();
const hash = await hashSecret(password);
const r = await db.query(
  `insert into platform_admins (id, name, email, password_hash) values ($1, $2, $3, $4)
   on conflict (lower(email)) do update set name = excluded.name, password_hash = excluded.password_hash, active = true returning email`,
  [uuidv7(), name, email, hash],
);
await db.end();
console.log(`platform admin ready: ${r.rows[0].email}`);
