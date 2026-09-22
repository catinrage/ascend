import { z } from 'zod';

export const logNutritionSchema = z.object({
	name: z.string().trim().min(1).max(120),
	calories: z.number().int().min(0).max(20000),
	proteinG: z.number().min(0).max(1000).default(0),
	carbsG: z.number().min(0).max(1000).default(0),
	fatG: z.number().min(0).max(1000).default(0)
});

export const setNutritionTargetSchema = z.object({
	calories: z.number().int().min(1).max(20000),
	proteinG: z.number().min(0).max(1000),
	carbsG: z.number().min(0).max(1000),
	fatG: z.number().min(0).max(1000)
});

export const createFoodSchema = z.object({
	name: z.string().trim().min(1).max(120),
	brand: z.string().trim().max(120).nullable(),
	servingDescription: z.string().trim().max(120).nullable(),
	kcalPer100g: z.number().int().min(0).max(5000),
	proteinPer100g: z.number().min(0).max(100),
	carbsPer100g: z.number().min(0).max(100),
	fatPer100g: z.number().min(0).max(100)
});

export const logFoodServingSchema = z.object({
	foodId: z.uuid(),
	amountG: z.number().int().min(1).max(10000),
	meal: z.string().trim().min(1).max(120)
});

export const createSavedMealSchema = z.object({
	name: z.string().trim().min(1).max(120),
	items: z
		.array(
			z.object({
				foodId: z.uuid(),
				amountG: z.number().int().min(1).max(10000)
			})
		)
		.min(1)
		.max(50)
});

export const logSavedMealSchema = z.object({
	id: z.uuid(),
	meal: z.string().trim().min(1).max(120)
});
