/**
 * Starts a private copy of the database in Docker, for tests and for trying changes.
 *
 *   npm run db:start   Start it, rebuilt from supabase/schema.sql plus any newer migrations
 *   npm run db:stop    Stop it and delete its data
 *   npm run dev:private   Run the app on it
 *
 * It writes the address, keys and test accounts to local-db/.env, which the tests and
 * `npm run dev:private` read. They only work on this machine.
 */

import { execFileSync } from 'child_process';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { TEST_ACCOUNTS, seedLocalDb } from './local-db-seed';

const ROOT = process.cwd();
const ENV_FILE = path.join(ROOT, 'local-db', '.env');
const SCHEMA_DIR = path.join(ROOT, 'supabase');
const CONTAINER = 'supabase_db_pinball-local';
const CLI = 'supabase@2.122.1';

// Same official images as the default registry, which limits anonymous downloads
const env = { SUPABASE_INTERNAL_IMAGE_REGISTRY: 'ghcr.io', ...process.env };

function supabaseCli(...args: string[]): string {
  return execFileSync('npx', ['--yes', CLI, ...args, '--workdir', 'local-db'], {
    encoding: 'utf-8',
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
    shell: process.platform === 'win32',
  });
}

function sql(input: string): string {
  return execFileSync(
    'docker',
    ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt'],
    { input, encoding: 'utf-8', stdio: ['pipe', 'pipe', 'inherit'] }
  );
}

const readSchemaFile = (name: string) => fs.readFileSync(path.join(SCHEMA_DIR, name), 'utf-8');

function loadStructure() {
  const schema = readSchemaFile('schema.sql');
  const triggers = readSchemaFile('schema-auth-triggers.sql');
  sql('drop schema public cascade; create schema public; grant usage on schema public to anon, authenticated, service_role;');
  sql(schema);
  sql(triggers);

  // The export already includes the migrations DEV had, so only newer ones are left to run
  const applied = new Set(readSchemaFile('schema-migrations.txt').split('\n').filter(Boolean));
  const migrationsDir = path.join(SCHEMA_DIR, 'migrations');
  for (const file of fs.readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
    if (applied.has(file.split('_')[0])) continue;
    console.log(`Applying ${file}`);
    sql(fs.readFileSync(path.join(migrationsDir, file), 'utf-8'));
  }
  sql("delete from auth.users; notify pgrst, 'reload schema';");
}

async function start() {
  supabaseCli('start');
  const status = JSON.parse(supabaseCli('status', '-o', 'json'));

  console.log('Loading the tables and access rules');
  loadStructure();

  console.log('Adding test accounts and tournaments');
  const password = randomUUID();
  const service = createClient(status.API_URL, status.SECRET_KEY);
  const ids = await seedLocalDb(service, password);

  const lines = [
    `NEXT_PUBLIC_SUPABASE_URL=${status.API_URL}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}`,
    `SUPABASE_SERVICE_KEY=${status.SECRET_KEY}`,
    // Not real: tests answer Match Play's requests themselves
    'MATCHPLAY_API_TOKEN=local',
    `TEST_PASSWORD=${password}`,
  ];
  fs.writeFileSync(ENV_FILE, lines.join('\n') + '\n');

  console.log(`\nReady. Run the app on it with: npm run dev:private`);
  console.log(`Accounts: ${TEST_ACCOUNTS.map((a) => a.email).join(', ')}`);
  console.log(`Password: see TEST_PASSWORD in local-db/.env (${ids.length} accounts)`);
}

function stop() {
  supabaseCli('stop', '--no-backup');
  fs.rmSync(ENV_FILE, { force: true });
}

function dev() {
  // These win over anything set in the shell or .env.local, so the app can't end up on
  // a hosted database
  const { parsed } = dotenv.config({ path: ENV_FILE, quiet: true, override: true });
  if (!parsed?.NEXT_PUBLIC_SUPABASE_URL?.startsWith('http://127.0.0.1:')) {
    throw new Error('No private database found. Start it with: npm run db:start');
  }
  execFileSync(process.execPath, ['node_modules/next/dist/bin/next', 'dev'], { stdio: 'inherit' });
}

async function main() {
  const command = process.argv[2];
  if (command === 'start') return start();
  if (command === 'stop') return stop();
  if (command === 'dev') return dev();
  throw new Error('Usage: local-db.ts start|stop|dev');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
