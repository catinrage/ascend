import { and, count, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '$lib/core/runtime';
import { appSettings, exerciseMuscles, exercises, muscles } from '$lib/core/db/schema';
import upstream from './exercise-library.json';
import { upstreamCorrections } from './ascend-additions';
import { exerciseCatalog as catalog } from './catalog';
import { catalogMeasure, planLibraryInstall, type CatalogExercise } from './plan';

/** Bump when exercise-library.json gains exercises so existing installs pick them up once. */
export const EXERCISE_LIBRARY_VERSION = 8;
/** The library version that introduced timed (duration) exercises. */
const MEASURE_LIBRARY_VERSION = 3;
/** The library version that switched cat and cow stretches from timed to counted. */
const SPINAL_FLOW_LIBRARY_VERSION = 6;
const SPINAL_FLOW_LIBRARY_IDS = ['fedb:Cat_Stretch', 'ascend:cow-stretch'];
/** The library version that corrected free-exercise-db instructions (upstreamCorrections). */
const CORRECTIONS_LIBRARY_VERSION = 7;
export const EXERCISE_LIBRARY_SIZE = catalog.length;

const APP_ID = 'app';
const INSERT_CHUNK = 100;
const TIMED_LIBRARY_IDS = catalog
	.filter((entry) => catalogMeasure(entry) === 'duration')
	.map((entry) => entry.libraryId);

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

/**
 * Marks installed library exercises that the catalog times (holds, stretches, cardio) as
 * duration-tracked. Only for data from before exercises had a measure, where every row
 * still has the default 'reps'; afterwards the owner's own choice is kept.
 */
export function applyCatalogMeasures() {
	return db
		.update(exercises)
		.set({ measure: 'duration' })
		.where(and(inArray(exercises.libraryId, TIMED_LIBRARY_IDS), eq(exercises.measure, 'reps')))
		.run().changes;
}

/** Switches cat and cow stretches, installed as timed before version 6, to counted reps. */
export function applySpinalFlowMeasures() {
	return db
		.update(exercises)
		.set({ measure: 'reps' })
		.where(
			and(inArray(exercises.libraryId, SPINAL_FLOW_LIBRARY_IDS), eq(exercises.measure, 'duration'))
		)
		.run().changes;
}

/**
 * Replaces the instructions of installed exercises that upstreamCorrections fixes, but only
 * where they are still the original free-exercise-db text, so the owner's edits are kept.
 */
export function applyUpstreamCorrections() {
	let changes = 0;
	for (const entry of upstream as CatalogExercise[]) {
		const instructions = upstreamCorrections[entry.libraryId]?.instructions;
		if (!instructions) continue;
		changes += db
			.update(exercises)
			.set({ instructions })
			.where(
				and(
					eq(exercises.libraryId, entry.libraryId),
					eq(exercises.instructions, entry.instructions)
				)
			)
			.run().changes;
	}
	return changes;
}

/** Installs the library once per library version. Existing exercises are left untouched. */
export function ensureExerciseLibraryInstalled() {
	const settings = db
		.select({ version: appSettings.exerciseLibraryVersion })
		.from(appSettings)
		.where(eq(appSettings.id, APP_ID))
		.get();
	if (!settings || settings.version >= EXERCISE_LIBRARY_VERSION) return null;
	if (settings.version < MEASURE_LIBRARY_VERSION) applyCatalogMeasures();
	if (settings.version < SPINAL_FLOW_LIBRARY_VERSION) applySpinalFlowMeasures();
	if (settings.version < CORRECTIONS_LIBRARY_VERSION) applyUpstreamCorrections();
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
