import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { env } from '$env/dynamic/private';
import * as schema from './schema';

function resolveDbPath(): string {
	// process.env wins so a test (or container) can override the value loaded from .env.
	const path = process.env.DATABASE_URL ?? env.DATABASE_URL ?? 'data/ascend.db';
	// Tests must never open the developer's own database: they insert fixtures and erase data.
	if (process.env.VITEST && resolve(path) === resolve('local.db')) {
		throw new Error(
			'Refusing to open local.db under the test runner; set DATABASE_URL to a temp file.'
		);
	}
	return path;
}

function createClient(dbPath: string): Database.Database {
	const dir = dirname(dbPath);
	if (dir !== '.' && dir !== '' && !existsSync(dir)) {
		mkdirSync(dir, { recursive: true });
	}
	const client = new Database(dbPath);
	client.pragma('journal_mode = WAL');
	client.pragma('foreign_keys = ON');
	client.pragma('busy_timeout = 5000');
	client.pragma('synchronous = NORMAL');
	return client;
}

export const databasePath = resolveDbPath();
const client = createClient(databasePath);

export const db: BetterSQLite3Database<typeof schema> = drizzle(client, { schema });
export { client as sqlite };
export type Db = typeof db;
