import { z } from 'zod';
export const createGoalSchema = z.object({
	name: z.string().trim().min(1).max(120),
	targetValue: z.number().int().min(1).max(1_000_000),
	unit: z.string().trim().min(1).max(20).default('kg')
});
