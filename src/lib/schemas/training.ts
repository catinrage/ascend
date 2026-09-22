import { z } from 'zod';

export const createPlanSchema = z.object({
	name: z.string().trim().min(1).max(120),
	dayName: z.string().trim().min(1).max(120)
});
