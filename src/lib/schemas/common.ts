import { z } from 'zod';

export const uuidSchema = z.uuid();
export const timestampMsSchema = z.number().int().nonnegative();
export const weightGSchema = z.number().int().min(0).max(1_000_000);
export const repsSchema = z.number().int().min(0).max(1000);
export const rirSchema = z.number().int().min(0).max(10);
export const rpeX10Schema = z.number().int().min(10).max(100);
export const pinSchema = z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits');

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
export const planStatusSchema = z.enum(['draft', 'active', 'completed', 'archived']);
export const scheduleModeSchema = z.enum(['weekly', 'sequential']);

export function nowMs(): number {
	return Date.now();
}

export function newId(): string {
	return crypto.randomUUID();
}
