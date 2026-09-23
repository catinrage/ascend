import { eq, isNotNull, count } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { appSettings, exerciseMuscles, exercises, muscles } from '$lib/server/db/schema';
import upstreamCatalog from './exercise-library.json';
import { ascendAdditions } from './ascend-additions';
import { planLibraryInstall, type CatalogExercise } from './plan';

const catalog: CatalogExercise[] = [...(upstreamCatalog as CatalogExercise[]), ...ascendAdditions];

/** Bump when exercise-library.json gains exercises so existing installs pick them up once. */
export const EXERCISE_LIBRARY_VERSION = 2;
export const EXERCISE_LIBRARY_SIZE = catalog.length;

const APP_ID = 'app';
const INSERT_CHUNK = 100;

function chunks<T>(rows: T[]): T[][] {
	return Array.from({ length: Math.ceil(rows.length / INSERT_CHUNK) }, (_, index) =>
		rows.slice(index * INSERT_CHUNK, (index + 1) * INSERT_CHUNK)
	);
}

/** Adds catalog exercises that are not already present. Never updates existing rows. */
export function installExerciseLibrary(now = Date.now()) {
	return db.transaction((tx) => {
		const plan = planLibraryInstall(
			catalog,
			{
				exercises: tx
					.select({ name: exercises.name, libraryId: exercises.libraryId })
					.from(exercises)
					.all(),
				muscles: tx.select({ id: muscles.id, name: muscles.name }).from(muscles).all()
			},
			() => crypto.randomUUID(),
			now
		);
		for (const rows of chunks(plan.muscles)) tx.insert(muscles).values(rows).run();
		for (const rows of chunks(plan.exercises)) tx.insert(exercises).values(rows).run();
		for (const rows of chunks(plan.links)) tx.insert(exerciseMuscles).values(rows).run();
		tx.update(appSettings)
			.set({ exerciseLibraryVersion: EXERCISE_LIBRARY_VERSION, updatedAt: now })
			.where(eq(appSettings.id, APP_ID))
			.run();
		return { added: plan.exercises.length, skipped: plan.skipped };
	});
}

/** Installs the library once per library version. Existing exercises are left untouched. */
export function ensureExerciseLibraryInstalled() {
	const settings = db
		.select({ version: appSettings.exerciseLibraryVersion })
		.from(appSettings)
		.where(eq(appSettings.id, APP_ID))
		.get();
	if (!settings || settings.version >= EXERCISE_LIBRARY_VERSION) return null;
	return installExerciseLibrary();
}

export function getExerciseLibraryStatus() {
	const installed = db
		.select({ value: count() })
		.from(exercises)
		.where(isNotNull(exercises.libraryId))
		.get();
	return { installed: installed?.value ?? 0, available: EXERCISE_LIBRARY_SIZE };
}
