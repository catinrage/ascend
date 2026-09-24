import { desc, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { exercises, goals } from '$lib/server/db/schema';
import type { createGoalSchema } from '$lib/schemas/goals';
import { UserError } from '$lib/server/errors';
export async function listGoals() {
	return db.select().from(goals).orderBy(desc(goals.startsAt));
}
export async function createGoal(input: typeof createGoalSchema._output) {
	if (input.exerciseId) {
		const exercise = (
			await db
				.select({ id: exercises.id })
				.from(exercises)
				.where(eq(exercises.id, input.exerciseId))
		)[0];
		if (!exercise) throw new UserError('Choose an exercise from your library.');
	}
	const now = Date.now();
	const row = {
		id: crypto.randomUUID(),
		type: input.type,
		name: input.name,
		exerciseId: input.exerciseId,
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

export async function completeGoal(id: string) {
	const completedAt = Date.now();
	await db.update(goals).set({ status: 'completed', completedAt }).where(eq(goals.id, id));
	return { id, completedAt };
}
