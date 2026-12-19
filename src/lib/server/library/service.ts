import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	bars,
	equipment,
	exerciseMuscles,
	exercises,
	muscles,
	plateInventory,
	workoutSessionExercises,
	workoutSets
} from '$lib/server/db/schema';
import { isAssisted } from '$lib/domain/assisted';
import { newId, nowMs } from '$lib/schemas/common';
import type {
	createBarSchema,
	createEquipmentSchema,
	createExerciseSchema,
	createMuscleSchema,
	assignExerciseMuscleSchema,
	savePlateInventorySchema,
	setExerciseLoadTypeSchema,
	setExerciseMeasureSchema,
	setExerciseUnilateralSchema
} from '$lib/schemas/library';
import { UserError } from '$lib/server/errors';

export async function listExercises() {
	return db.select().from(exercises).where(eq(exercises.active, 1)).orderBy(asc(exercises.name));
}

export type ExerciseSummary = {
	id: string;
	name: string;
	loadType: string;
	measure: string;
	unilateral: boolean;
	category: string | null;
	equipmentCategory: string | null;
	level: string | null;
	defaultRestSeconds: number;
	isLibrary: boolean;
	primaryMuscles: string[];
	secondaryMuscles: string[];
};

/** Active exercises with their muscles, without long text fields, for browsing and pickers. */
export function listExerciseSummaries(): ExerciseSummary[] {
	const rows = db
		.select({
			id: exercises.id,
			name: exercises.name,
			loadType: exercises.loadType,
			measure: exercises.measure,
			unilateral: exercises.unilateral,
			category: exercises.category,
			equipmentCategory: exercises.equipmentCategory,
			level: exercises.level,
			defaultRestSeconds: exercises.defaultRestSeconds,
			libraryId: exercises.libraryId
		})
		.from(exercises)
		.where(eq(exercises.active, 1))
		.orderBy(asc(exercises.name))
		.all();
	const muscleNames = musclesByExercise();
	return rows.map(({ libraryId, unilateral, ...row }) => ({
		...row,
		unilateral: unilateral === 1,
		isLibrary: libraryId !== null,
		primaryMuscles: muscleNames.get(row.id)?.primary ?? [],
		secondaryMuscles: muscleNames.get(row.id)?.secondary ?? []
	}));
}

export function getExerciseDetail(id: string) {
	const exercise = db.select().from(exercises).where(eq(exercises.id, id)).get();
	if (!exercise) return null;
	const muscleLinks = db
		.select({
			muscleId: exerciseMuscles.muscleId,
			name: muscles.name,
			role: exerciseMuscles.role,
			contribution: exerciseMuscles.contribution
		})
		.from(exerciseMuscles)
		.innerJoin(muscles, eq(exerciseMuscles.muscleId, muscles.id))
		.where(eq(exerciseMuscles.exerciseId, id))
		.orderBy(asc(muscles.name))
		.all();
	return { ...exercise, muscles: muscleLinks };
}

function musclesByExercise() {
	const links = db
		.select({
			exerciseId: exerciseMuscles.exerciseId,
			role: exerciseMuscles.role,
			name: muscles.name
		})
		.from(exerciseMuscles)
		.innerJoin(muscles, eq(exerciseMuscles.muscleId, muscles.id))
		.orderBy(asc(muscles.name))
		.all();
	const grouped = new Map<string, { primary: string[]; secondary: string[] }>();
	for (const link of links) {
		const entry = grouped.get(link.exerciseId) ?? { primary: [], secondary: [] };
		(link.role === 'primary' ? entry.primary : entry.secondary).push(link.name);
		grouped.set(link.exerciseId, entry);
	}
	return grouped;
}

export async function createExercise(input: typeof createExerciseSchema._output) {
	const timestamp = nowMs();
	const exercise = {
		id: newId(),
		...input,
		notes: input.notes ?? null,
		active: 1,
		createdAt: timestamp,
		updatedAt: timestamp
	};
	await db.insert(exercises).values(exercise);
	return exercise;
}

/** Switches an exercise between counting reps and timing sets. Logged history is kept as is. */
export async function setExerciseMeasure(input: typeof setExerciseMeasureSchema._output) {
	const updated = db
		.update(exercises)
		.set({ measure: input.measure, updatedAt: nowMs() })
		.where(eq(exercises.id, input.id))
		.run();
	if (updated.changes === 0) throw new UserError('Exercise not found.');
	return input;
}

/** Sets whether new sets log each side on its own. Logged history is kept as is. */
export async function setExerciseUnilateral(input: typeof setExerciseUnilateralSchema._output) {
	const updated = db
		.update(exercises)
		.set({ unilateral: input.unilateral ? 1 : 0, updatedAt: nowMs() })
		.where(eq(exercises.id, input.id))
		.run();
	if (updated.changes === 0) throw new UserError('Exercise not found.');
	return input;
}

/**
 * Changes how an exercise's weight is read, e.g. marking a dip machine as assisted. Its logged
 * sets are the same movement, so they are re-read the same way: assistance adds no volume.
 */
export async function setExerciseLoadType(input: typeof setExerciseLoadTypeSchema._output) {
	const assisted = isAssisted(input.loadType);
	return db.transaction((tx) => {
		const updated = tx
			.update(exercises)
			.set({ loadType: input.loadType, updatedAt: nowMs() })
			.where(eq(exercises.id, input.id))
			.run();
		if (updated.changes === 0) throw new UserError('Exercise not found.');
		const sessionExerciseIds = tx
			.select({ id: workoutSessionExercises.id })
			.from(workoutSessionExercises)
			.where(eq(workoutSessionExercises.exerciseId, input.id));
		tx.update(workoutSets)
			.set({
				loadType: input.loadType,
				normalizedExternalWeightG: assisted ? null : workoutSets.displayWeightG,
				assistanceWeightG: assisted ? workoutSets.displayWeightG : null
			})
			.where(inArray(workoutSets.sessionExerciseId, sessionExerciseIds))
			.run();
		return input;
	});
}

export async function listEquipment() {
	return db.select().from(equipment).where(eq(equipment.active, 1)).orderBy(asc(equipment.name));
}

export async function createEquipment(input: typeof createEquipmentSchema._output) {
	const item = { id: newId(), ...input, notes: input.notes ?? null, active: 1 };
	await db.insert(equipment).values(item);
	return item;
}

export async function listBars() {
	return db.select().from(bars).where(eq(bars.active, 1)).orderBy(asc(bars.name));
}

export async function createBar(input: typeof createBarSchema._output) {
	const bar = {
		id: newId(),
		...input,
		equipmentId: input.equipmentId ?? null,
		notes: input.notes ?? null,
		active: 1
	};
	await db.insert(bars).values(bar);
	return bar;
}

export async function listPlateInventory() {
	return db
		.select()
		.from(plateInventory)
		.where(eq(plateInventory.active, 1))
		.orderBy(asc(plateInventory.weightG));
}

export async function savePlateInventory(input: typeof savePlateInventorySchema._output) {
	const existing = (
		await db
			.select({ id: plateInventory.id })
			.from(plateInventory)
			.where(eq(plateInventory.weightG, input.weightG))
			.limit(1)
	)[0];
	if (existing) {
		await db
			.update(plateInventory)
			.set({ availableCount: input.availableCount, active: 1 })
			.where(eq(plateInventory.id, existing.id));
		return { id: existing.id, ...input, active: 1 };
	}
	const plate = { id: newId(), ...input, active: 1 };
	await db.insert(plateInventory).values(plate);
	return plate;
}

export async function listMuscles() {
	return db.select().from(muscles).orderBy(asc(muscles.name));
}

export async function createMuscle(input: typeof createMuscleSchema._output) {
	const existing = (
		await db.select().from(muscles).where(eq(muscles.name, input.name)).limit(1)
	)[0];
	if (existing) return existing;
	const muscle = { id: newId(), name: input.name };
	await db.insert(muscles).values(muscle);
	return muscle;
}

export async function listExerciseMuscles() {
	return db
		.select({
			exerciseId: exerciseMuscles.exerciseId,
			muscleId: exerciseMuscles.muscleId,
			muscleName: muscles.name,
			role: exerciseMuscles.role,
			contribution: exerciseMuscles.contribution
		})
		.from(exerciseMuscles)
		.innerJoin(muscles, eq(exerciseMuscles.muscleId, muscles.id))
		.orderBy(asc(muscles.name));
}

export async function assignExerciseMuscle(input: typeof assignExerciseMuscleSchema._output) {
	const [exercise, muscle] = await Promise.all([
		db
			.select({ id: exercises.id })
			.from(exercises)
			.where(eq(exercises.id, input.exerciseId))
			.limit(1),
		db.select({ id: muscles.id }).from(muscles).where(eq(muscles.id, input.muscleId)).limit(1)
	]);
	if (!exercise[0] || !muscle[0]) throw new UserError('Choose a valid exercise and muscle.');
	const existing = (
		await db
			.select({ exerciseId: exerciseMuscles.exerciseId })
			.from(exerciseMuscles)
			.where(
				and(
					eq(exerciseMuscles.exerciseId, input.exerciseId),
					eq(exerciseMuscles.muscleId, input.muscleId)
				)
			)
			.limit(1)
	)[0];
	if (existing) {
		await db
			.update(exerciseMuscles)
			.set({ role: input.role, contribution: input.contribution })
			.where(
				and(
					eq(exerciseMuscles.exerciseId, input.exerciseId),
					eq(exerciseMuscles.muscleId, input.muscleId)
				)
			);
	} else {
		await db.insert(exerciseMuscles).values(input);
	}
	return input;
}
