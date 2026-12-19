import {
	createFood,
	createSavedMeal,
	getNutritionHistory,
	getNutritionOverview,
	getTodayNutrition,
	listFoods,
	listSavedMeals,
	logFoodServing,
	logNutrition,
	logSavedMeal,
	setNutritionTarget
} from '$lib/core/nutrition/service';
import {
	createFoodSchema,
	createSavedMealSchema,
	logFoodServingSchema,
	logNutritionSchema,
	logSavedMealSchema,
	setNutritionTargetSchema
} from '$lib/schemas/nutrition';
import { command, query } from '../rpc.svelte';

export const getTodayNutritionData = query(async () => getTodayNutrition());
export const getNutritionOverviewData = query(async () => getNutritionOverview());
export const getFoodsData = query(async () => listFoods());
export const getSavedMealsData = query(async () => listSavedMeals());
export const getNutritionHistoryData = query(async () => getNutritionHistory());
export const addNutrition = command(logNutritionSchema, async (input) => logNutrition(input));
export const addFood = command(createFoodSchema, async (input) => createFood(input));
export const addFoodServing = command(logFoodServingSchema, async (input) => logFoodServing(input));
export const addSavedMeal = command(createSavedMealSchema, async (input) => createSavedMeal(input));
export const addSavedMealToDay = command(logSavedMealSchema, async (input) => logSavedMeal(input));
export const saveNutritionTarget = command(setNutritionTargetSchema, async (input) =>
	setNutritionTarget(input)
);
