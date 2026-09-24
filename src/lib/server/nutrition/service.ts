import { and, asc, desc, eq, gte, isNull, lt } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	foods,
	nutritionEntries,
	nutritionTargets,
	savedMealItems,
	savedMeals
} from '$lib/server/db/schema';
import type {
	createFoodSchema,
	createSavedMealSchema,
	logFoodServingSchema,
	logSavedMealSchema,
	setNutritionTargetSchema
} from '$lib/schemas/nutrition';
import { UserError } from '$lib/server/errors';

export async function logNutrition(input: {
	name: string;
	calories: number;
	proteinG: number;
	carbsG: number;
	fatG: number;
}) {
	const now = Date.now();
	const row = {
		id: crypto.randomUUID(),
		consumedAt: now,
		foodId: null,
		amountG: null,
		calories: input.calories,
		proteinX10: Math.round(input.proteinG * 10),
		carbsX10: Math.round(input.carbsG * 10),
		fatX10: Math.round(input.fatG * 10),
		waterMl: null,
		meal: input.name,
		notes: null
	};
	await db.insert(nutritionEntries).values(row);
	return row;
}

export async function getTodayNutrition() {
	const start = new Date();
	start.setHours(0, 0, 0, 0);
	return db
		.select()
		.from(nutritionEntries)
		.where(
			and(
				gte(nutritionEntries.consumedAt, start.getTime()),
				lt(nutritionEntries.consumedAt, start.getTime() + 86_400_000)
			)
		)
		.orderBy(desc(nutritionEntries.consumedAt));
}

export async function getNutritionOverview() {
	const entries = await getTodayNutrition();
	const target =
		(
			await db.select().from(nutritionTargets).orderBy(desc(nutritionTargets.startsAt)).limit(1)
		)[0] ?? null;
	return {
		entries,
		target,
		totals: entries.reduce(
			(total, entry) => ({
				calories: total.calories + entry.calories,
				proteinX10: total.proteinX10 + entry.proteinX10,
				carbsX10: total.carbsX10 + entry.carbsX10,
				fatX10: total.fatX10 + entry.fatX10
			}),
			{ calories: 0, proteinX10: 0, carbsX10: 0, fatX10: 0 }
		)
	};
}

export async function setNutritionTarget(input: typeof setNutritionTargetSchema._output) {
	const timestamp = Date.now();
	const target = {
		id: crypto.randomUUID(),
		startsAt: timestamp,
		endsAt: null,
		calories: input.calories,
		proteinX10: Math.round(input.proteinG * 10),
		carbsX10: Math.round(input.carbsG * 10),
		fatX10: Math.round(input.fatG * 10),
		waterMl: null
	};
	db.transaction((tx) => {
		tx.update(nutritionTargets)
			.set({ endsAt: timestamp })
			.where(isNull(nutritionTargets.endsAt))
			.run();
		tx.insert(nutritionTargets).values(target).run();
	});
	return target;
}

export async function listFoods() {
	return db.select().from(foods).orderBy(asc(foods.name));
}

export async function createFood(input: typeof createFoodSchema._output) {
	const food = {
		id: crypto.randomUUID(),
		name: input.name,
		brand: input.brand,
		servingDescription: input.servingDescription,
		kcalPer100g: input.kcalPer100g,
		proteinPer100gX10: Math.round(input.proteinPer100g * 10),
		carbsPer100gX10: Math.round(input.carbsPer100g * 10),
		fatPer100gX10: Math.round(input.fatPer100g * 10),
		notes: null
	};
	await db.insert(foods).values(food);
	return food;
}

function servingEntry(
	food: typeof foods.$inferSelect,
	amountG: number,
	meal: string,
	consumedAt = Date.now()
) {
	const ratio = amountG / 100;
	return {
		id: crypto.randomUUID(),
		consumedAt,
		foodId: food.id,
		amountG,
		calories: Math.round(food.kcalPer100g * ratio),
		proteinX10: Math.round(food.proteinPer100gX10 * ratio),
		carbsX10: Math.round(food.carbsPer100gX10 * ratio),
		fatX10: Math.round(food.fatPer100gX10 * ratio),
		waterMl: null,
		meal,
		notes: null
	};
}

export async function logFoodServing(input: typeof logFoodServingSchema._output) {
	const food = (await db.select().from(foods).where(eq(foods.id, input.foodId)).limit(1))[0];
	if (!food) throw new UserError('Food not found.');
	const entry = servingEntry(food, input.amountG, input.meal);
	await db.insert(nutritionEntries).values(entry);
	return entry;
}

export async function listSavedMeals() {
	const meals = await db.select().from(savedMeals).orderBy(asc(savedMeals.name));
	return Promise.all(
		meals.map(async (meal) => ({
			...meal,
			items: await db
				.select({
					id: savedMealItems.id,
					foodId: savedMealItems.foodId,
					amountG: savedMealItems.amountG,
					foodName: foods.name,
					kcalPer100g: foods.kcalPer100g
				})
				.from(savedMealItems)
				.leftJoin(foods, eq(savedMealItems.foodId, foods.id))
				.where(eq(savedMealItems.savedMealId, meal.id))
		}))
	);
}

export async function createSavedMeal(input: typeof createSavedMealSchema._output) {
	const knownFoods = await db.select({ id: foods.id }).from(foods);
	const knownIds = new Set(knownFoods.map((food) => food.id));
	if (input.items.some((item) => !knownIds.has(item.foodId))) {
		throw new UserError('A saved-meal food no longer exists.');
	}
	const meal = { id: crypto.randomUUID(), name: input.name, createdAt: Date.now() };
	db.transaction((tx) => {
		tx.insert(savedMeals).values(meal).run();
		tx.insert(savedMealItems)
			.values(
				input.items.map((item) => ({
					id: crypto.randomUUID(),
					savedMealId: meal.id,
					foodId: item.foodId,
					amountG: item.amountG,
					notes: null
				}))
			)
			.run();
	});
	return meal;
}

export async function logSavedMeal(input: typeof logSavedMealSchema._output) {
	const meal = (await db.select().from(savedMeals).where(eq(savedMeals.id, input.id)).limit(1))[0];
	if (!meal) throw new UserError('Saved meal not found.');
	const items = await db
		.select({ item: savedMealItems, food: foods })
		.from(savedMealItems)
		.innerJoin(foods, eq(savedMealItems.foodId, foods.id))
		.where(eq(savedMealItems.savedMealId, meal.id));
	if (items.length === 0) throw new UserError('This saved meal has no available foods.');
	const consumedAt = Date.now();
	const entries = items.map(({ item, food }) =>
		servingEntry(food, item.amountG, input.meal, consumedAt)
	);
	await db.insert(nutritionEntries).values(entries);
	return { mealId: meal.id, entries: entries.length };
}

export async function getNutritionHistory(days = 14) {
	const start = new Date();
	start.setHours(0, 0, 0, 0);
	start.setDate(start.getDate() - (days - 1));
	const entries = await db
		.select()
		.from(nutritionEntries)
		.where(gte(nutritionEntries.consumedAt, start.getTime()))
		.orderBy(asc(nutritionEntries.consumedAt));
	const byDay = new Map<
		string,
		{ date: string; calories: number; proteinX10: number; carbsX10: number; fatX10: number }
	>();
	for (const entry of entries) {
		const measured = new Date(entry.consumedAt);
		const date = `${measured.getFullYear()}-${String(measured.getMonth() + 1).padStart(2, '0')}-${String(measured.getDate()).padStart(2, '0')}`;
		const day = byDay.get(date) ?? { date, calories: 0, proteinX10: 0, carbsX10: 0, fatX10: 0 };
		day.calories += entry.calories;
		day.proteinX10 += entry.proteinX10;
		day.carbsX10 += entry.carbsX10;
		day.fatX10 += entry.fatX10;
		byDay.set(date, day);
	}
	return [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date));
}
