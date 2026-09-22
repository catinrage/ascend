import { z } from 'zod';
import { weightGSchema, timestampMsSchema } from '$lib/schemas/common';

export const logBodyWeightSchema = z.object({
	weightG: weightGSchema,
	measuredAt: timestampMsSchema.optional(),
	condition: z.string().max(50).optional(),
	notes: z.string().max(500).optional()
});

export type LogBodyWeightInput = z.infer<typeof logBodyWeightSchema>;
