import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { sqlite } from '$lib/server/db';
import { ensureAppInitialized } from '$lib/server/auth/init';

let initialized = false;

export async function initDatabase(): Promise<void> {
	if (initialized) return;
	// drizzle folder is relative to project root at runtime (built output keeps ./drizzle)
	const candidates = ['./drizzle', 'drizzle'];
	let lastError: unknown = null;
	for (const folder of candidates) {
		try {
			migrate(sqlite as never, { migrationsFolder: folder } as never);
			lastError = null;
			break;
		} catch (e) {
			lastError = e;
		}
	}
	if (lastError) throw lastError;
	await ensureAppInitialized();
	initialized = true;
}
