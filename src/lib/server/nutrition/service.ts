import { and, desc, gte, isNull, lt } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { nutritionEntries, nutritionTargets } from '$lib/server/db/schema';
import type { setNutritionTargetSchema } from '$lib/schemas/nutrition';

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
	await db.transaction(async (tx) => {
		await tx
			.update(nutritionTargets)
			.set({ endsAt: timestamp })
			.where(isNull(nutritionTargets.endsAt));
		await tx.insert(nutritionTargets).values(target);
	});
	return target;
}
