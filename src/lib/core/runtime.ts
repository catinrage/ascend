import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type * as schema from './db/schema';

export type CoreDb = BetterSQLite3Database<typeof schema>;

export type SqliteRunResult = { changes: number };

export type SqlitePreparedCompat = {
	run: (...params: unknown[]) => SqliteRunResult;
	get: (...params: unknown[]) => unknown;
	all: (...params: unknown[]) => unknown[];
	columns: () => { name: string }[];
};

export type SqliteCompat = {
	pragma: (source: string) => unknown;
	prepare: (sql: string) => SqlitePreparedCompat;
	transaction: <T>(fn: () => T) => () => T;
};

export type PhotoFileStore = {
	writePhoto: (filename: string, bytes: Uint8Array) => Promise<void>;
	readPhoto: (filename: string) => Promise<Uint8Array>;
	deletePhoto: (filename: string) => Promise<void>;
	clearPhotos: () => Promise<void>;
	resolvePhotoSrc?: (id: string, filename: string) => Promise<string | undefined>;
};

export type AutomaticBackup = { name: string; sizeBytes: number; createdAt: number };

export type BackupFileStore = {
	listBackups: () => Promise<AutomaticBackup[]>;
	writeBackup: (name: string, jsonContent: string) => Promise<void>;
	readBackup: (name: string) => Promise<string | null>;
	deleteBackup: (name: string) => Promise<void>;
	keepCount: () => number;
};

export type CoreRuntime = {
	db: CoreDb;
	sqlite: SqliteCompat;
	photos: PhotoFileStore;
	backups: BackupFileStore;
};

let activeRuntime: CoreRuntime | null = null;

export function configureCoreRuntime(runtime: CoreRuntime): void {
	activeRuntime = runtime;
}

export function getCoreRuntime(): CoreRuntime {
	if (!activeRuntime) {
		throw new Error('Ascend core runtime has not been initialized yet.');
	}
	return activeRuntime;
}

function createProxy<T extends object>(select: () => T): T {
	return new Proxy({} as T, {
		get(_target, prop) {
			const target = select();
			const value = Reflect.get(target, prop, target);
			return typeof value === 'function' ? value.bind(target) : value;
		},
		has(_target, prop) {
			return prop in select();
		},
		ownKeys() {
			return Reflect.ownKeys(select());
		},
		getOwnPropertyDescriptor(_target, prop) {
			return Reflect.getOwnPropertyDescriptor(select(), prop);
		}
	});
}

export const db: CoreDb = createProxy(() => getCoreRuntime().db);
export const sqlite: SqliteCompat = createProxy(() => getCoreRuntime().sqlite);
export type Db = CoreDb;
