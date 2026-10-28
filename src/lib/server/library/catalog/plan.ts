// Decides what installing the bundled exercise library adds. Installing is additive:
// exercises that already exist (same library id, or same name in any letter case) are
// skipped so user edits are never overwritten.
import type { ExerciseMeasure } from '$lib/schemas/common';

export type CatalogExercise = {
	id: string;
	libraryId: string;
	name: string;
	category: string;
	equipmentCategory: string;
	loadType: string;
	level: string | null;
	mechanic: string | null;
	force: string | null;
	defaultRestSeconds: number;
	instructions: string;
	primaryMuscles: string[];
	secondaryMuscles: string[];
	/** Overrides the measure derived by catalogMeasure. */
	measure?: ExerciseMeasure;
};

export type ExistingLibrary = {
	exercises: { name: string; libraryId: string | null }[];
	muscles: { id: string; name: string }[];
};

const PRIMARY_CONTRIBUTION = 1;
// Loaded carries are prescribed by time; the source leaves their force empty.
const CARRY = /farmer'?s walk|yoke walk|rickshaw carry/i;
// Cat and cow stretches are flowed through for reps; the source marks Cat Stretch static.
const SPINAL_FLOW = /^(cat|cow|cat-cow) stretch$/i;

/** Static holds, static stretches, cardio and carries are timed; everything else counts reps. */
export function catalogMeasure(entry: CatalogExercise): ExerciseMeasure {
	if (entry.measure) return entry.measure;
	if (SPINAL_FLOW.test(entry.name)) return 'reps';
	if (entry.force === 'static' || entry.category === 'cardio' || CARRY.test(entry.name)) {
		return 'duration';
	}
	return 'reps';
}
const SECONDARY_CONTRIBUTION = 0.5;

// One arm or one leg at a time, where the two sides can differ in strength.
export const ONE_SIDED =
	/\b(one|single)[- ](arm|leg|legged)\b|concentration curl|side plank|split squat|side bend/i;

/** Whether the catalog exercise is done one side at a time. */
export function catalogUnilateral(entry: Pick<CatalogExercise, 'name'>): boolean {
	return ONE_SIDED.test(entry.name);
}

export function planLibraryInstall(
	catalog: CatalogExercise[],
	existing: ExistingLibrary,
	newId: () => string,
	now: number
) {
	const takenNames = new Set(existing.exercises.map((exercise) => exercise.name.toLowerCase()));
	const takenLibraryIds = new Set(existing.exercises.map((exercise) => exercise.libraryId));
	const muscleIds = new Map(
		existing.muscles.map((muscle) => [muscle.name.toLowerCase(), muscle.id])
	);
	const muscles: { id: string; name: string }[] = [];
	const exercises = [];
	const links: { exerciseId: string; muscleId: string; role: string; contribution: number }[] = [];

	const muscleId = (name: string) => {
		const key = name.toLowerCase();
		let id = muscleIds.get(key);
		if (!id) {
			id = newId();
			muscleIds.set(key, id);
			muscles.push({ id, name });
		}
		return id;
	};

	for (const entry of catalog) {
		if (takenLibraryIds.has(entry.libraryId) || takenNames.has(entry.name.toLowerCase())) continue;
		takenNames.add(entry.name.toLowerCase());
		exercises.push({
			id: entry.id,
			libraryId: entry.libraryId,
			name: entry.name,
			category: entry.category,
			equipmentCategory: entry.equipmentCategory,
			loadType: entry.loadType,
			measure: catalogMeasure(entry),
			unilateral: catalogUnilateral(entry) ? 1 : 0,
			level: entry.level,
			mechanic: entry.mechanic,
			force: entry.force,
			defaultRestSeconds: entry.defaultRestSeconds,
			instructions: entry.instructions,
			active: 1,
			createdAt: now,
			updatedAt: now
		});
		for (const name of entry.primaryMuscles) {
			links.push({
				exerciseId: entry.id,
				muscleId: muscleId(name),
				role: 'primary',
				contribution: PRIMARY_CONTRIBUTION
			});
		}
		for (const name of entry.secondaryMuscles) {
			links.push({
				exerciseId: entry.id,
				muscleId: muscleId(name),
				role: 'secondary',
				contribution: SECONDARY_CONTRIBUTION
			});
		}
	}

	return { exercises, muscles, links, skipped: catalog.length - exercises.length };
}
