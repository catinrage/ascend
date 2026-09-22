import { command, query } from '$app/server';
import { logNutritionSchema } from '$lib/schemas/nutrition';
import { getTodayNutrition, logNutrition } from '$lib/server/nutrition/service';
export const getTodayNutritionData = query(async () => getTodayNutrition());
export const addNutrition = command(logNutritionSchema, async (input) => logNutrition(input));
