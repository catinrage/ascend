import { drizzle } from 'drizzle-orm/sql-js';
import initSqlJs, { type BindParams, type Database as SqlJsDb, type SqlValue } from 'sql.js';
import * as schema from '$lib/core/db/schema';
import { ensureExerciseLibraryInstalled } from '$lib/core/library/catalog/install';
import {
	configureCoreRuntime,
	type CoreDb,
	type SqliteCompat,
	type SqlitePreparedCompat
} from '$lib/core/runtime';
import { ensureAppInitialized } from '$lib/core/settings/service';
import { runBundledMigrations } from './migrate';
import {
	createMobileBackupStore,
	createMobilePhotoStore,
	readMobileDatabaseBytes,
	writeMobileDatabaseBytes
} from './storage';

let rawDatabase: SqlJsDb | null = null;
let readyPromise: Promise<void> | null = null;
let persistChain: Promise<void> = Promise.resolve();
let transactionDepth = 0;

function normalizeBindParams(params: unknown[]): BindParams | undefined {
	if (params.length === 0) return undefined;
	if (
		params.length === 1 &&
		params[0] &&
		typeof params[0] === 'object' &&
		!ArrayBuffer.isView(params[0]) &&
		!Array.isArray(params[0])
	) {
		const record: Record<string, SqlValue> = {};
		for (const [key, value] of Object.entries(params[0] as Record<string, unknown>)) {
			record[key] = value === undefined ? null : (value as SqlValue);
		}
		return record;
	}
	return params.map((value) => (value === undefined ? null : (value as SqlValue)));
}

function wrapPrepareForChanges(sqlDb: SqlJsDb): void {
	const originalPrepare = sqlDb.prepare.bind(sqlDb);
	sqlDb.prepare = ((sql: string, params?: BindParams) => {
		const stmt = originalPrepare(sql, params);
		return new Proxy(stmt, {
			get(target, prop) {
				if (prop === 'run') {
					return (runParams?: BindParams) => {
						target.run(runParams);
						return { changes: sqlDb.getRowsModified() };
					};
				}
				const value = Reflect.get(target, prop, target);
				return typeof value === 'function' ? value.bind(target) : value;
			}
		});
	}) as typeof sqlDb.prepare;
}

function createSqliteCompat(sqlDb: SqlJsDb): SqliteCompat {
	return {
		pragma(source: string) {
			const results = sqlDb.exec(`PRAGMA ${source}`);
			if (!results[0]) return [];
			const { columns, values } = results[0];
			return values.map((row) => {
				const record: Record<string, SqlValue> = {};
				columns.forEach((column, index) => {
					record[column] = row[index] ?? null;
				});
				return record;
			});
		},
		prepare(sql: string): SqlitePreparedCompat {
			return {
				run(...params: unknown[]) {
					const stmt = sqlDb.prepare(sql);
					try {
						stmt.run(normalizeBindParams(params));
						return { changes: sqlDb.getRowsModified() };
					} finally {
						stmt.free();
					}
				},
				get(...params: unknown[]) {
					const stmt = sqlDb.prepare(sql);
					try {
						const bind = normalizeBindParams(params);
						if (bind !== undefined) stmt.bind(bind);
						if (!stmt.step()) return undefined;
						return stmt.getAsObject();
					} finally {
						stmt.free();
					}
				},
				all(...params: unknown[]) {
					const stmt = sqlDb.prepare(sql);
					try {
						const bind = normalizeBindParams(params);
						if (bind !== undefined) stmt.bind(bind);
						const rows: Record<string, SqlValue>[] = [];
						while (stmt.step()) {
							rows.push(stmt.getAsObject());
						}
						return rows;
					} finally {
						stmt.free();
					}
				},
				columns() {
					const stmt = sqlDb.prepare(sql);
					try {
						return stmt.getColumnNames().map((name) => ({ name }));
					} finally {
						stmt.free();
					}
				}
			};
		},
		transaction<T>(fn: () => T) {
			return () => {
				const nested = transactionDepth > 0;
				const savepoint = `ascend_sp_${transactionDepth}`;
				transactionDepth += 1;
				sqlDb.exec(nested ? `SAVEPOINT ${savepoint}` : 'BEGIN');
				try {
					const result = fn();
					sqlDb.exec(nested ? `RELEASE SAVEPOINT ${savepoint}` : 'COMMIT');
					return result;
				} catch (error) {
					sqlDb.exec(
						nested
							? `ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint}`
							: 'ROLLBACK'
					);
					throw error;
				} finally {
					transactionDepth -= 1;
				}
			};
		}
	};
}

export async function ensureMobileReady(): Promise<void> {
	if (!readyPromise) {
		readyPromise = initialize().catch((error) => {
			readyPromise = null;
			throw error;
		});
	}
	return readyPromise;
}

async function initialize(): Promise<void> {
	const SQL = await initSqlJs(
		typeof window === 'undefined' ? undefined : { locateFile: () => '/sql-wasm.wasm' }
	);
	const savedBytes = await readMobileDatabaseBytes();
	const sqlDb =
		savedBytes && savedBytes.byteLength > 0 ? new SQL.Database(savedBytes) : new SQL.Database();
	sqlDb.exec('PRAGMA foreign_keys = ON');
	wrapPrepareForChanges(sqlDb);
	rawDatabase = sqlDb;
	transactionDepth = 0;

	const drizzleDb = drizzle(sqlDb, { schema }) as unknown as CoreDb;
	configureCoreRuntime({
		db: drizzleDb,
		sqlite: createSqliteCompat(sqlDb),
		photos: createMobilePhotoStore(),
		backups: createMobileBackupStore()
	});

	await runBundledMigrations(drizzleDb);
	await ensureAppInitialized();
	try {
		const result = ensureExerciseLibraryInstalled();
		if (result) {
			console.info(`[library] added ${result.added} exercises (${result.skipped} already present)`);
		}
	} catch (error) {
		console.error('[library] exercise library install failed', error);
	}
	await persistMobileDatabase();
}

export function persistMobileDatabase(): Promise<void> {
	const next = persistChain.then(
		async () => {
			if (!rawDatabase) return;
			const bytes = rawDatabase.export();
			await writeMobileDatabaseBytes(bytes);
		},
		async () => {
			if (!rawDatabase) return;
			const bytes = rawDatabase.export();
			await writeMobileDatabaseBytes(bytes);
		}
	);
	persistChain = next.then(
		() => undefined,
		() => undefined
	);
	return next;
}

export async function flushMobileDatabase(): Promise<void> {
	if (!rawDatabase) return;
	await persistMobileDatabase();
}

export function resetMobileDatabaseHandleForTests(): void {
	rawDatabase?.close();
	rawDatabase = null;
	readyPromise = null;
	transactionDepth = 0;
}
