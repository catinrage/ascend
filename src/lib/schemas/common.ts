import { z } from 'zod';

export const uuidSchema = z.uuid();
export const timestampMsSchema = z.number().int().nonnegative();
export const weightGSchema = z.number().int().min(0).max(1_000_000);
export const repsSchema = z.number().int().min(0).max(1000);
export const rirSchema = z.number().int().min(0).max(10);
export const rpeX10Schema = z.number().int().min(10).max(100);
export const loadTypeSchema = z.enum([
	'barbell',
	'dumbbell_per_hand',
	'machine_stack',
	'plate_loaded_machine',
	'bodyweight',
	'bodyweight_plus_weight',
	'bodyweight_assisted',
	'cable',
	'fixed_weight',
	'other'
]);

/** Whether an exercise's sets are counted in reps or timed in seconds. */
export const exerciseMeasureSchema = z.enum(['reps', 'duration']);
export type ExerciseMeasure = z.infer<typeof exerciseMeasureSchema>;
export const durationSecondsSchema = z.number().int().min(1).max(86_400);

export const setTypeSchema = z.enum([
	'warmup',
	'working',
	'backoff',
	'drop',
	'failure',
	'amrap',
	'technique',
	'other'
]);

export const setStatusSchema = z.enum(['planned', 'completed', 'skipped', 'unplanned']);

export const sessionStatusSchema = z.enum(['active', 'completed', 'abandoned']);
/** A gym day from the training plan, or exercises done at home outside the plan. */
export const sessionKindSchema = z.enum(['gym', 'home']);
export type SessionKind = z.infer<typeof sessionKindSchema>;
export const planStatusSchema = z.enum(['draft', 'active', 'completed', 'archived']);
export const scheduleModeSchema = z.enum(['weekly', 'sequential']);

export function nowMs(): number {
	return Date.now();
}

export function newId(): string {
	return crypto.randomUUID();
}
