// Starts the production build against a fresh, seeded SQLite database so
// manual and screenshot checks never touch a personal database.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { seed } from './sandbox-seed.mjs';

const dataDir = resolve('.sandbox');
const databasePath = resolve(dataDir, 'ascend.db');
rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });

const client = new Database(databasePath);
client.pragma('journal_mode = WAL');
client.pragma('foreign_keys = ON');
migrate(drizzle(client), { migrationsFolder: resolve('drizzle') });
seed(client);
client.close();

const server = spawn(process.execPath, ['build'], {
	stdio: 'inherit',
	env: {
		...process.env,
		DATABASE_URL: databasePath,
		PORT: process.env.PORT ?? '4173',
		HOST: '127.0.0.1',
		ORIGIN: `http://127.0.0.1:${process.env.PORT ?? '4173'}`
	}
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
server.on('exit', (code) => process.exit(code ?? 0));
