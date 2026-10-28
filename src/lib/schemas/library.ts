import { z } from 'zod';
import { exerciseMeasureSchema, loadTypeSchema, weightGSchema } from './common';

const nameSchema = z.string().trim().min(1).max(120);

export const createExerciseSchema = z.object({
	name: nameSchema,
	loadType: loadTypeSchema,
	measure: exerciseMeasureSchema.default('reps'),
	defaultRestSeconds: z.number().int().min(0).max(3600).default(90),
	notes: z.string().trim().max(4000).optional()
});

export const setExerciseMeasureSchema = z.object({
	id: z.uuid(),
	measure: exerciseMeasureSchema
});

export const setExerciseUnilateralSchema = z.object({
	id: z.uuid(),
	unilateral: z.boolean()
});

export const setExerciseLoadTypeSchema = z.object({
	id: z.uuid(),
	loadType: loadTypeSchema
});

export const createEquipmentSchema = z.object({
	name: nameSchema,
	type: z.enum([
		'barbell',
		'ez_bar',
		'trap_bar',
		'smith',
		'dumbbell',
		'cable',
		'machine_stack',
		'plate_loaded_machine',
		'bodyweight',
		'other'
	]),
	baseWeightG: weightGSchema.default(0),
	notes: z.string().trim().max(4000).optional()
});

export const createBarSchema = z.object({
	name: nameSchema,
	weightG: weightGSchema.positive(),
	equipmentId: z.string().uuid().optional(),
	notes: z.string().trim().max(4000).optional()
});

export const savePlateInventorySchema = z.object({
	weightG: weightGSchema.positive(),
	availableCount: z.number().int().min(0).max(100)
});

export const createMuscleSchema = z.object({ name: nameSchema });

export const assignExerciseMuscleSchema = z.object({
	exerciseId: z.uuid(),
	muscleId: z.uuid(),
	role: z.enum(['primary', 'secondary', 'stabilizer']),
	contribution: z.number().min(0).max(1)
});
