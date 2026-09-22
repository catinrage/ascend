import { z } from 'zod';

export const logNutritionSchema = z.object({
	name: z.string().trim().min(1).max(120),
	calories: z.number().int().min(0).max(20000),
	proteinG: z.number().min(0).max(1000).default(0),
	carbsG: z.number().min(0).max(1000).default(0),
	fatG: z.number().min(0).max(1000).default(0)
});
