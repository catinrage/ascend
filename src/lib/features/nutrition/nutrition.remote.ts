import { command, query } from '$app/server';
import { logNutritionSchema, setNutritionTargetSchema } from '$lib/schemas/nutrition';
import {
	getNutritionOverview,
	getTodayNutrition,
	logNutrition,
	setNutritionTarget
} from '$lib/server/nutrition/service';
export const getTodayNutritionData = query(async () => getTodayNutrition());
export const getNutritionOverviewData = query(async () => getNutritionOverview());
export const addNutrition = command(logNutritionSchema, async (input) => logNutrition(input));
export const saveNutritionTarget = command(setNutritionTargetSchema, async (input) =>
	setNutritionTarget(input)
);
