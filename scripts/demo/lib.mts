/**
 * Shared pieces of the laptop rehearsal (`scripts/demo/raptai.mts`).
 *
 * The only database these functions touch is `attendance_demo` on this machine: every one that
 * runs SQL checks the name itself rather than trusting its caller. Files go under `.demo/`,
 * which git ignores.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '../..');
export const DEMO_DIR = join(ROOT, '.demo');
export const STORAGE_DIR = join(DEMO_DIR, 'storage');
export const DEMO_DB = 'attendance_demo';
export const DEMO_PORT = 8180;
export const DEMO_URL = `http://127.0.0.1:${DEMO_PORT}`;

export function ensureDemoDir(): void {
  mkdirSync(DEMO_DIR, { recursive: true });
  mkdirSync(STORAGE_DIR, { recursive: true });
}

/** The dev connection from `.env`, read without ever printing it. */
export function devConnection(): URL {
  const envText = readFileSync(join(ROOT, '.env'), 'utf8');
  const raw = envText.match(/^DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/m)?.[1];
  if (!raw) throw new Error('DATABASE_URL tiada dalam .env');
  const url = new URL(raw);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
    throw new Error('Ditolak: pangkalan data dalam .env bukan di mesin ini.');
  }
  return url;
}

export function devDatabaseName(): string {
  return devConnection().pathname.slice(1);
}

export function demoDatabaseUrl(): string {
  const url = devConnection();
  url.pathname = `/${DEMO_DB}`;
  return url.toString();
}

function mysqlBin(name: 'mysql' | 'mysqldump'): string {
  const installed = `C:/Program Files/MySQL/MySQL Server 8.0/bin/${name}.exe`;
  return existsSync(installed) ? installed : name;
}

function clientArgs(): { args: string[]; env: NodeJS.ProcessEnv } {
  const url = devConnection();
  return {
    args: ['-h', url.hostname, '-P', url.port || '3306', '-u', decodeURIComponent(url.username)],
    env: { ...process.env, MYSQL_PWD: decodeURIComponent(url.password) },
  };
}

function cleanStderr(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => line && !/Using a password/.test(line))
    .join('\n');
}

function refuseUnlessDemo(database: string): void {
  if (database !== DEMO_DB) throw new Error(`Ditolak: alat demo hanya menulis ke ${DEMO_DB} (bukan ${database}).`);
  if (database === devDatabaseName()) throw new Error('Ditolak: nama pangkalan data demo sama dengan dev.');
}

/** Runs SQL against the demo database and returns tab-separated rows. */
export function demoSql(sql: string): string {
  refuseUnlessDemo(DEMO_DB);
  const { args, env } = clientArgs();
  const result = spawnSync(mysqlBin('mysql'), [...args, '--default-character-set=utf8mb4', '-N', '-B', DEMO_DB, '-e', sql], {
    env,
    maxBuffer: 1 << 28,
  });
  if (result.status !== 0) throw new Error(`mysql gagal: ${cleanStderr(result.stderr.toString())}`);
  return result.stdout.toString();
}

/** Server-level SQL (no default database), used only to create or drop the demo database. */
function serverSql(sql: string): string {
  const { args, env } = clientArgs();
  const result = spawnSync(mysqlBin('mysql'), [...args, '-N', '-B', '-e', sql], { env });
  if (result.status !== 0) throw new Error(`mysql gagal: ${cleanStderr(result.stderr.toString())}`);
  return result.stdout.toString();
}

export function demoDatabaseExists(): boolean {
  return serverSql(`SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='${DEMO_DB}'`).trim() === '1';
}

export function recreateDemoDatabase(): void {
  refuseUnlessDemo(DEMO_DB);
  serverSql(`DROP DATABASE IF EXISTS \`${DEMO_DB}\``);
  serverSql(`CREATE DATABASE \`${DEMO_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
}

export function dumpDemoTo(file: string): void {
  refuseUnlessDemo(DEMO_DB);
  const { args, env } = clientArgs();
  const fd = openSync(file, 'w');
  const result = spawnSync(mysqlBin('mysqldump'), [...args, '--single-transaction', '--routines', '--no-tablespaces', DEMO_DB], {
    env,
    stdio: ['ignore', fd, 'pipe'],
  });
  if (result.status !== 0) throw new Error(`mysqldump gagal: ${cleanStderr(result.stderr.toString())}`);
}

export function loadIntoDemo(file: string): void {
  refuseUnlessDemo(DEMO_DB);
  const { args, env } = clientArgs();
  const result = spawnSync(mysqlBin('mysql'), [...args, '--default-character-set=utf8mb4', DEMO_DB], {
    env,
    stdio: [openSync(file, 'r'), 'pipe', 'pipe'],
    maxBuffer: 1 << 28,
  });
  if (result.status !== 0) throw new Error(`mysql gagal: ${cleanStderr(result.stderr.toString())}`);
}

/** One value from the dev `.env`, read without printing it. */
function devEnvValue(name: string): string {
  const envText = readFileSync(join(ROOT, '.env'), 'utf8');
  const value = envText.match(new RegExp(`^${name}\\s*=\\s*"?([^"\\r\\n]+)"?`, 'm'))?.[1];
  if (!value) throw new Error(`${name} tiada dalam .env`);
  return value;
}

/**
 * The environment the rehearsal server and the demo script run with, against `attendance_demo`.
 *
 * The rehearsal copy is a copy of a production-like database, so it is read with the key that
 * encrypted it (the dev key, from `.env`), as production reads its own. What keeps it from
 * reaching anybody is `DEMO_MODE`: every outbound connection is refused, workers stay off.
 * Nothing else from `.env` comes along (no terminal address or password). 2FA is enforced as on
 * production, so the demo logins are rehearsed with their authenticator codes.
 */
export function demoEnv(): NodeJS.ProcessEnv {
  const keep = ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'HOMEDRIVE', 'HOMEPATH', 'ComSpec', 'windir'];
  const base: NodeJS.ProcessEnv = {};
  for (const key of keep) if (process.env[key] !== undefined) base[key] = process.env[key];
  return {
    ...base,
    NODE_ENV: 'development',
    DEMO_MODE: 'true',
    DATABASE_URL: demoDatabaseUrl(),
    PORT: String(DEMO_PORT),
    HOST: '127.0.0.1',
    RUN_WORKERS: 'false',
    REQUIRE_ADMIN_2FA: 'true',
    CONNECTOR_MODE: 'direct',
    ENCRYPTION_KEY: devEnvValue('ENCRYPTION_KEY'),
    SESSION_SECRET: devEnvValue('SESSION_SECRET'),
    INGEST_PASSWORD: devEnvValue('INGEST_PASSWORD'),
    STORAGE_DIR: STORAGE_DIR,
    BACKUP_DIR: join(DEMO_DIR, 'backups'),
    WEB_DIST_DIR: join(ROOT, 'apps', 'web', 'dist'),
    LOG_LEVEL: 'warn',
  };
}

export function tsxCli(): string {
  return join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
}
