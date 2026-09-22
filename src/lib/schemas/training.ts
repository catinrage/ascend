import { z } from 'zod';

export const createPlanSchema = z.object({
	name: z.string().trim().min(1).max(120),
	dayName: z.string().trim().min(1).max(120)
});

export const addPlanExerciseSchema = z.object({
	planDayId: z.uuid(),
	exerciseId: z.uuid(),
	setCount: z.number().int().min(1).max(12).default(3),
	restSeconds: z.number().int().min(0).max(3600).default(90)
});

export const logWorkoutSetSchema = z.object({
	sessionExerciseId: z.uuid(),
	reps: z.number().int().min(1).max(1000),
	displayWeightG: z.number().int().min(0).max(1_000_000)
});
