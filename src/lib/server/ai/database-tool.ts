// Read-only SQL access for the assistant. A separate connection opened read-only means no
// statement can change data; the guards below also keep credentials and raw pages out of reach.
import Database from 'better-sqlite3';
import { databasePath } from '$lib/server/db';

export const MAX_ROWS = 200;
const HIDDEN = /\b(ai_settings|push_keys|push_subscriptions|sqlite_dbpage|__drizzle_migrations)\b/i;

let connection: Database.Database | null = null;

function readOnlyDatabase() {
	connection ??= new Database(databasePath, { readonly: true, fileMustExist: true });
	return connection;
}

export function closeReadOnlyDatabase() {
	connection?.close();
	connection = null;
}

export type QueryResult = { rows: Record<string, unknown>[]; rowCount: number; truncated: boolean };

export function runReadOnlyQuery(sql: string): QueryResult {
	const statement = sql.trim().replace(/;\s*$/, '');
	if (HIDDEN.test(statement)) throw new Error('That table is not available to the assistant.');
	// prepare() rejects more than one statement; readonly/reader reject writes and PRAGMA setters.
	const prepared = readOnlyDatabase().prepare(statement);
	if (!prepared.readonly || !prepared.reader) {
		throw new Error('Only read-only SELECT queries are allowed.');
	}
	const rows: Record<string, unknown>[] = [];
	// Read one row past the cap to know whether the result was cut off.
	for (const row of prepared.iterate() as IterableIterator<Record<string, unknown>>) {
		rows.push(row);
		if (rows.length > MAX_ROWS) break;
	}
	const truncated = rows.length > MAX_ROWS;
	const visible = truncated ? rows.slice(0, MAX_ROWS) : rows;
	return { rows: visible, rowCount: visible.length, truncated };
}

/** Tables and columns the assistant may query, as compact `table(column type, …)` lines. */
export function describeSchema() {
	const database = readOnlyDatabase();
	const tables = database
		.prepare(
			`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
		)
		.all() as { name: string }[];
	return tables
		.filter((table) => !HIDDEN.test(table.name))
		.map((table) => {
			const columns = database.prepare(`PRAGMA table_info("${table.name}")`).all() as {
				name: string;
				type: string;
			}[];
			return `${table.name}(${columns.map((column) => `${column.name} ${column.type.toLowerCase()}`).join(', ')})`;
		})
		.join('\n');
}
