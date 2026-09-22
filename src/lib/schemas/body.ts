import { z } from 'zod';
import { weightGSchema, timestampMsSchema } from '$lib/schemas/common';

export const logBodyWeightSchema = z.object({
	weightG: weightGSchema,
	measuredAt: timestampMsSchema.optional(),
	condition: z.string().max(50).optional(),
	notes: z.string().max(500).optional()
});

export const logBodyMeasurementSchema = z
	.object({
		type: z.enum(['waist', 'chest', 'hips', 'neck', 'arm', 'thigh', 'calf', 'custom']),
		customName: z.string().trim().min(1).max(80).nullable().default(null),
		valueMm: z.number().int().min(10).max(3000),
		measuredAt: timestampMsSchema.optional(),
		notes: z.string().trim().max(500).nullable().default(null)
	})
	.superRefine((input, context) => {
		if (input.type === 'custom' && !input.customName) {
			context.addIssue({
				code: 'custom',
				path: ['customName'],
				message: 'Name the custom measurement.'
			});
		}
	});

export const startBodyPhaseSchema = z.object({
	phase: z.enum(['cut', 'bulk', 'recomp', 'maintenance']),
	targetWeightG: weightGSchema.nullable(),
	notes: z.string().trim().max(1000).nullable()
});

export const saveProgressPhotoSchema = z.object({
	type: z.enum(['front', 'side', 'back', 'other']),
	dataUrl: z.string().max(12_000_000),
	capturedAt: timestampMsSchema.optional(),
	bodyWeightG: weightGSchema.nullable(),
	notes: z.string().trim().max(500).nullable()
});

export type LogBodyWeightInput = z.infer<typeof logBodyWeightSchema>;
export type LogBodyMeasurementInput = z.infer<typeof logBodyMeasurementSchema>;
export type StartBodyPhaseInput = z.infer<typeof startBodyPhaseSchema>;
export type SaveProgressPhotoInput = z.infer<typeof saveProgressPhotoSchema>;
