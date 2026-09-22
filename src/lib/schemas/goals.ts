import { z } from 'zod';
export const createGoalSchema = z
	.object({
		type: z.enum(['bodyweight', 'strength', 'reps', 'consistency']),
		name: z.string().trim().min(1).max(120),
		exerciseId: z.uuid().nullable().default(null),
		targetValue: z.number().int().min(1).max(1_000_000),
		unit: z.string().trim().min(1).max(20).default('kg')
	})
	.superRefine((input, context) => {
		if ((input.type === 'strength' || input.type === 'reps') && !input.exerciseId) {
			context.addIssue({
				code: 'custom',
				path: ['exerciseId'],
				message: 'Choose an exercise for this goal.'
			});
		}
	});

export const completeGoalSchema = z.object({ id: z.uuid() });
