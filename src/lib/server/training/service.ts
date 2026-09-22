import { desc, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { trainingPlanDays, trainingPlans } from '$lib/server/db/schema';
import { newId, nowMs } from '$lib/schemas/common';
import type { createPlanSchema } from '$lib/schemas/training';

export async function listPlans() {
	return db.select().from(trainingPlans).orderBy(desc(trainingPlans.updatedAt));
}

export async function createActivePlan(input: typeof createPlanSchema._output) {
	const timestamp = nowMs();
	const plan = {
		id: newId(),
		name: input.name,
		description: null,
		status: 'active',
		scheduleMode: 'sequential',
		startsAt: timestamp,
		endsAt: null,
		coachNotes: null,
		createdAt: timestamp,
		updatedAt: timestamp
	};
	const day = {
		id: newId(),
		planId: plan.id,
		name: input.dayName,
		title: null,
		position: 0,
		description: null,
		notes: null
	};

	await db.transaction(async (tx) => {
		await tx
			.update(trainingPlans)
			.set({ status: 'archived', updatedAt: timestamp })
			.where(eq(trainingPlans.status, 'active'));
		await tx.insert(trainingPlans).values(plan);
		await tx.insert(trainingPlanDays).values(day);
	});

	return { plan, day };
}
