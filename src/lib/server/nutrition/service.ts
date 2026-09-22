import { desc, gte } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { nutritionEntries } from '$lib/server/db/schema';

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
		.where(gte(nutritionEntries.consumedAt, start.getTime()))
		.orderBy(desc(nutritionEntries.consumedAt));
}
