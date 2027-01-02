/**
 * Writes what a new tenant's database is built from: the whole schema as SQL, and the English
 * wording. Part of `build:prod`, so a tenant always starts on the version that is running.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { DICTIONARIES } from './translations/dictionaries.js';

const server = fileURLToPath(new URL('../apps/server/', import.meta.url));
const output = `${server}tenant-assets/`;
mkdirSync(output, { recursive: true });

const schema = execFileSync(
  'npx',
  ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema', 'prisma/schema.prisma', '--script'],
  {
    cwd: server,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    shell: process.platform === 'win32',
    // Nothing is connected to. The Prisma configuration only insists that an address is present.
    env: { ...process.env, DATABASE_URL: process.env['DATABASE_URL'] ?? 'mysql://none:none@127.0.0.1:3306/none' },
  },
);
if (!schema.includes('CREATE TABLE `staff`')) throw new Error('The generated schema is not complete');
writeFileSync(`${output}schema.sql`, schema);
writeFileSync(`${output}labels-en.json`, JSON.stringify(DICTIONARIES['en']));
console.log(`Tenant assets written to ${output}`);
