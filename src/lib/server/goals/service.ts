import { desc, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { goals } from '$lib/server/db/schema';
export async function listGoals() {
	return db.select().from(goals).where(eq(goals.status, 'active')).orderBy(desc(goals.startsAt));
}
export async function createGoal(input: { name: string; targetValue: number; unit: string }) {
	const now = Date.now();
	const row = {
		id: crypto.randomUUID(),
		type: 'bodyweight',
		name: input.name,
		exerciseId: null,
		measurementType: null,
		startValue: null,
		targetValue: input.targetValue,
		unit: input.unit,
		startsAt: now,
		targetAt: null,
		completedAt: null,
		status: 'active',
		notes: null
	};
	await db.insert(goals).values(row);
	return row;
}
