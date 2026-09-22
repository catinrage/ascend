import { asc, desc, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	exercises,
	plannedExercises,
	plannedSets,
	planScheduleSlots,
	trainingPlanDays,
	trainingPlans
} from '$lib/server/db/schema';
import { newId, nowMs } from '$lib/schemas/common';
import type {
	addPlanDaySchema,
	addPlanExerciseSchema,
	createPlanSchema,
	savePlanScheduleSchema
} from '$lib/schemas/training';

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

export async function getActivePlanBuilder() {
	const plan =
		(await db.select().from(trainingPlans).where(eq(trainingPlans.status, 'active')))[0] ?? null;
	if (!plan) return null;
	const days = await db
		.select()
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, plan.id))
		.orderBy(asc(trainingPlanDays.position));
	const daysWithExercises = await Promise.all(
		days.map(async (day) => {
			const rows = await db
				.select({
					id: plannedExercises.id,
					position: plannedExercises.position,
					restSeconds: plannedExercises.restSeconds,
					notes: plannedExercises.notes,
					targetRir: plannedExercises.targetRir,
					name: exercises.name
				})
				.from(plannedExercises)
				.innerJoin(exercises, eq(plannedExercises.exerciseId, exercises.id))
				.where(eq(plannedExercises.planDayId, day.id))
				.orderBy(asc(plannedExercises.position));
			return {
				...day,
				exercises: await Promise.all(
					rows.map(async (exercise) => {
						const sets = await db
							.select()
							.from(plannedSets)
							.where(eq(plannedSets.plannedExerciseId, exercise.id))
							.orderBy(asc(plannedSets.position));
						return { ...exercise, setCount: sets.length, sets };
					})
				)
			};
		})
	);
	return { plan, days: daysWithExercises };
}

export async function addPlanExercise(input: typeof addPlanExerciseSchema._output) {
	const exercise = (await db.select().from(exercises).where(eq(exercises.id, input.exerciseId)))[0];
	if (!exercise || exercise.active !== 1) throw new Error('Choose an active exercise.');
	const existing = await db
		.select()
		.from(plannedExercises)
		.where(eq(plannedExercises.planDayId, input.planDayId))
		.orderBy(desc(plannedExercises.position))
		.limit(1);
	const plannedExercise = {
		id: newId(),
		planDayId: input.planDayId,
		exerciseId: input.exerciseId,
		exerciseVariantId: null,
		position: (existing[0]?.position ?? -1) + 1,
		restSeconds: input.restSeconds,
		notes: input.notes,
		supersetGroup: null,
		targetRir: input.targetRir,
		targetRpeX10: null,
		targetTempo: null,
		isAmrap: 0,
		isFailure: 0,
		isUnilateral: 0,
		isCorrective: 0,
		isDropSet: 0,
		alternativesJson: null
	};
	await db.transaction(async (tx) => {
		await tx.insert(plannedExercises).values(plannedExercise);
		await tx.insert(plannedSets).values(
			Array.from({ length: input.setCount }, (_, position) => ({
				id: newId(),
				plannedExerciseId: plannedExercise.id,
				position,
				type: 'working',
				minReps: input.minReps,
				maxReps: input.maxReps,
				targetWeightG: null,
				targetDurationSeconds: null,
				rir: input.targetRir,
				rpeX10: null,
				notes: null
			}))
		);
	});
	return plannedExercise;
}

export async function addActivePlanDay(input: typeof addPlanDaySchema._output) {
	const plan =
		(await db.select().from(trainingPlans).where(eq(trainingPlans.status, 'active')))[0] ?? null;
	if (!plan) throw new Error('Create an active plan before adding a training day.');
	const lastDay = await db
		.select({ position: trainingPlanDays.position })
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, plan.id))
		.orderBy(desc(trainingPlanDays.position))
		.limit(1);
	const day = {
		id: newId(),
		planId: plan.id,
		name: input.name,
		title: null,
		position: (lastDay[0]?.position ?? -1) + 1,
		description: null,
		notes: null
	};
	await db.transaction(async (tx) => {
		await tx.insert(trainingPlanDays).values(day);
		await tx.update(trainingPlans).set({ updatedAt: nowMs() }).where(eq(trainingPlans.id, plan.id));
	});
	return day;
}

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
	if (!plan) throw new Error('Create an active plan before scheduling it.');
	const days = await db
		.select({ id: trainingPlanDays.id })
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, plan.id));
	const knownDayIds = new Set(days.map((day) => day.id));
	if (input.slots.some((slot) => !knownDayIds.has(slot.planDayId))) {
		throw new Error('A scheduled day does not belong to the active plan.');
	}
	const timestamp = nowMs();
	await db.transaction(async (tx) => {
		await tx.delete(planScheduleSlots).where(eq(planScheduleSlots.planId, plan.id));
		if (input.scheduleMode === 'weekly' && input.slots.length > 0) {
			await tx.insert(planScheduleSlots).values(
				input.slots.map((slot, position) => ({
					id: newId(),
					planId: plan.id,
					planDayId: slot.planDayId,
					weekday: slot.weekday,
					position
				}))
			);
		}
		await tx
			.update(trainingPlans)
			.set({ scheduleMode: input.scheduleMode, updatedAt: timestamp })
			.where(eq(trainingPlans.id, plan.id));
	});
	return { scheduleMode: input.scheduleMode, slots: input.slots };
}
