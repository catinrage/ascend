// Weekly schedule for the active plan. Plan editing lives in ./plans.ts.
import { asc, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { planScheduleSlots, trainingPlanDays, trainingPlans } from '$lib/server/db/schema';
import { newId, nowMs } from '$lib/schemas/common';
import type { savePlanScheduleSchema } from '$lib/schemas/training';
import { UserError } from '$lib/server/errors';

export async function getActivePlanSchedule() {
	const plan =
		(await db.select().from(trainingPlans).where(eq(trainingPlans.status, 'active')))[0] ?? null;
	if (!plan) return null;
	const [days, slots] = await Promise.all([
		db
			.select()
			.from(trainingPlanDays)
			.where(eq(trainingPlanDays.planId, plan.id))
			.orderBy(asc(trainingPlanDays.position)),
		db
			.select({ planDayId: planScheduleSlots.planDayId, weekday: planScheduleSlots.weekday })
			.from(planScheduleSlots)
			.where(eq(planScheduleSlots.planId, plan.id))
			.orderBy(asc(planScheduleSlots.weekday))
	]);
	return { plan, days, slots };
}

export async function saveActivePlanSchedule(input: typeof savePlanScheduleSchema._output) {
	const plan =
		(await db.select().from(trainingPlans).where(eq(trainingPlans.status, 'active')))[0] ?? null;
	if (!plan) throw new UserError('Create an active plan before scheduling it.');
	const days = await db
		.select({ id: trainingPlanDays.id })
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, plan.id));
	const knownDayIds = new Set(days.map((day) => day.id));
	if (input.slots.some((slot) => !knownDayIds.has(slot.planDayId))) {
		throw new UserError('A scheduled day does not belong to the active plan.');
	}
	const timestamp = nowMs();
	db.transaction((tx) => {
		tx.delete(planScheduleSlots).where(eq(planScheduleSlots.planId, plan.id)).run();
		if (input.scheduleMode === 'weekly' && input.slots.length > 0) {
			tx.insert(planScheduleSlots)
				.values(
					input.slots.map((slot, position) => ({
						id: newId(),
						planId: plan.id,
						planDayId: slot.planDayId,
						weekday: slot.weekday,
						position
					}))
				)
				.run();
		}
		tx.update(trainingPlans)
			.set({ scheduleMode: input.scheduleMode, updatedAt: timestamp })
			.where(eq(trainingPlans.id, plan.id))
			.run();
	});
	return { scheduleMode: input.scheduleMode, slots: input.slots };
}
