import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { env } from '$env/dynamic/private';
import * as schema from './schema';

function resolveDbPath(): string {
	return env.DATABASE_URL ?? process.env.DATABASE_URL ?? 'data/ascend.db';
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
