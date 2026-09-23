import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { db } from '$lib/server/db';
import { ensureAppInitialized } from '$lib/server/settings/service';
import { ensureExerciseLibraryInstalled } from '$lib/server/library/catalog/install';

let initialized = false;

export async function initDatabase(): Promise<void> {
	if (initialized) return;
	// drizzle folder is relative to project root at runtime (built output keeps ./drizzle)
	const candidates = ['./drizzle', 'drizzle'];
	let lastError: unknown = null;
	for (const folder of candidates) {
		try {
			migrate(db, { migrationsFolder: folder });
			lastError = null;
			break;
		} catch (e) {
			lastError = e;
		}
	}
	if (lastError) throw lastError;
	await ensureAppInitialized();
	// The bundled exercise library is optional seed data, not a schema prerequisite:
	// a failure is logged and retried on the next start instead of blocking the app.
	try {
		const result = ensureExerciseLibraryInstalled();
		if (result)
			console.info(`[library] added ${result.added} exercises (${result.skipped} already present)`);
	} catch (error) {
		console.error('[library] exercise library install failed', error);
	}
	initialized = true;
}
