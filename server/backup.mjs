import { backup } from 'node:sqlite';
import { chmod, rename, rm } from 'node:fs/promises';
import { openDb } from './db.mjs';

const [destination] = process.argv.slice(2);
if (!destination || !process.env.RETRO_DB) throw new Error('Укажите путь и RETRO_DB');
const temporary = destination + '.partial';
process.umask(0o077);
const db = openDb(process.env.RETRO_DB);
try {
  await backup(db, temporary);
  await chmod(temporary, 0o600);
  await rename(temporary, destination);
} finally {
  db.close();
  await rm(temporary, { force: true });
}
