import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
import { existsSync, mkdirSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { env } from '$env/dynamic/private';
import * as schema from '$lib/core/db/schema';
import {
	configureCoreRuntime,
	type BackupFileStore,
	type PhotoFileStore,
	type SqliteCompat
} from '$lib/core/runtime';
import { UserError } from '$lib/core/errors';

const DEFAULT_BACKUP_KEEP = 14;
const setting = (name: string) => process.env[name] ?? env[name];

function resolveDbPath(): string {
	if (process.env.CAPACITOR === '1') return ':memory:';
	// process.env wins so a test (or container) can override the value loaded from .env.
	const path = setting('DATABASE_URL') ?? 'data/ascend.db';
	// Tests must never open the developer's own database: they insert fixtures and erase data.
	if (process.env.VITEST && resolve(path) === resolve('local.db')) {
		throw new Error(
			'Refusing to open local.db under the test runner; set DATABASE_URL to a temp file.'
		);
	}
	return path;
}

function createClient(dbPath: string): Database.Database {
	if (dbPath !== ':memory:') {
		const dir = dirname(dbPath);
		if (dir !== '.' && dir !== '' && !existsSync(dir)) {
			mkdirSync(dir, { recursive: true });
		}
	}
	const client = new Database(dbPath);
	if (dbPath !== ':memory:') {
		client.pragma('journal_mode = WAL');
	}
	client.pragma('foreign_keys = ON');
	client.pragma('busy_timeout = 5000');
	client.pragma('synchronous = NORMAL');
	return client;
}

function resolveBackupDir(dbPath: string) {
	return resolve(setting('BACKUP_DIR') || join(dirname(dbPath), 'backups'));
}

function createNodePhotoStore(dbPath: string): PhotoFileStore {
	const photoDirectory = join(dirname(dbPath), 'progress-photos');
	const photoFilePath = (filePath: string) => {
		if (basename(filePath) !== filePath) throw new UserError('Invalid progress photo path.');
		return join(photoDirectory, filePath);
	};
	return {
		async writePhoto(filename, bytes) {
			await mkdir(photoDirectory, { recursive: true });
			await writeFile(photoFilePath(filename), bytes);
		},
		async readPhoto(filename) {
			return new Uint8Array(await readFile(photoFilePath(filename)));
		},
		async deletePhoto(filename) {
			await rm(photoFilePath(filename), { force: true });
		},
		async clearPhotos() {
			await rm(photoDirectory, { recursive: true, force: true });
		}
	};
}

function createNodeBackupStore(dbPath: string): BackupFileStore {
	const directory = () => resolveBackupDir(dbPath);
	const backupPath = (name: string) => {
		if (basename(name) !== name) throw new UserError('Invalid backup name.');
		return join(directory(), name);
	};
	return {
		async listBackups() {
			const dir = directory();
			const names = await readdir(dir).catch(() => [] as string[]);
			return Promise.all(
				names.map(async (name) => {
					const info = await stat(join(dir, name));
					return { name, sizeBytes: info.size, createdAt: info.mtimeMs };
				})
			);
		},
		async writeBackup(name, jsonContent) {
			const dir = directory();
			await mkdir(dir, { recursive: true });
			const path = backupPath(name);
			await writeFile(`${path}.partial`, jsonContent);
			await rename(`${path}.partial`, path);
		},
		async readBackup(name) {
			try {
				return await readFile(backupPath(name), 'utf8');
			} catch {
				return null;
			}
		},
		async deleteBackup(name) {
			await rm(backupPath(name), { force: true });
		},
		keepCount() {
			const value = Number(setting('BACKUP_KEEP'));
			return Number.isInteger(value) && value > 0 ? value : DEFAULT_BACKUP_KEEP;
		}
	};
}

export const databasePath = resolveDbPath();
const client = createClient(databasePath);

export const db: BetterSQLite3Database<typeof schema> = drizzle(client, { schema });
export { client as sqlite };
export type Db = typeof db;

configureCoreRuntime({
	db,
	sqlite: client as unknown as SqliteCompat,
	photos: createNodePhotoStore(databasePath),
	backups: createNodeBackupStore(databasePath)
});
