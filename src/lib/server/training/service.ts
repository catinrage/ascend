import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	exercises,
	plannedExercises,
	plannedSets,
	planScheduleSlots,
	trainingPlanDays,
	trainingPlans,
	workoutSessions
} from '$lib/server/db/schema';
import { newId, nowMs } from '$lib/schemas/common';
import type {
	addPlanDaySchema,
	addPlanExerciseSchema,
	createPlanSchema,
	movePlanDaySchema,
	movePlannedExerciseSchema,
	updatePlanDaySchema,
	updateActivePlanSchema,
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

export async function updateActivePlan(input: typeof updateActivePlanSchema._output) {
	const plan =
		(await db.select().from(trainingPlans).where(eq(trainingPlans.status, 'active')))[0] ?? null;
	if (!plan) throw new Error('There is no active plan to update.');
	const updatedAt = nowMs();
	await db
		.update(trainingPlans)
		.set({ ...input, updatedAt })
		.where(eq(trainingPlans.id, plan.id));
	return { id: plan.id, ...input, updatedAt };
}

export async function archivePlan(id: string) {
	const plan = (
		await db.select({ id: trainingPlans.id }).from(trainingPlans).where(eq(trainingPlans.id, id))
	)[0];
	if (!plan) throw new Error('Plan not found.');
	await db
		.update(trainingPlans)
		.set({ status: 'archived', endsAt: nowMs(), updatedAt: nowMs() })
		.where(eq(trainingPlans.id, id));
	return { id, status: 'archived' as const };
}

export async function activatePlan(id: string) {
	const plan = (
		await db.select({ id: trainingPlans.id }).from(trainingPlans).where(eq(trainingPlans.id, id))
	)[0];
	if (!plan) throw new Error('Plan not found.');
	const timestamp = nowMs();
	await db.transaction(async (tx) => {
		await tx
			.update(trainingPlans)
			.set({ status: 'archived', endsAt: timestamp, updatedAt: timestamp })
			.where(eq(trainingPlans.status, 'active'));
		await tx
			.update(trainingPlans)
			.set({ status: 'active', startsAt: timestamp, endsAt: null, updatedAt: timestamp })
			.where(eq(trainingPlans.id, id));
	});
	return { id, status: 'active' as const };
}

async function getActivePlannedExercise(id: string) {
	return (
		await db
			.select({
				id: plannedExercises.id,
				planDayId: plannedExercises.planDayId,
				position: plannedExercises.position
			})
			.from(plannedExercises)
			.innerJoin(trainingPlanDays, eq(plannedExercises.planDayId, trainingPlanDays.id))
			.innerJoin(trainingPlans, eq(trainingPlanDays.planId, trainingPlans.id))
			.where(and(eq(plannedExercises.id, id), eq(trainingPlans.status, 'active')))
			.limit(1)
	)[0];
}

export async function movePlannedExercise(input: typeof movePlannedExerciseSchema._output) {
	const exercise = await getActivePlannedExercise(input.id);
	if (!exercise) throw new Error('Exercise not found in the active plan.');
	const ordered = await db
		.select({ id: plannedExercises.id, position: plannedExercises.position })
		.from(plannedExercises)
		.where(eq(plannedExercises.planDayId, exercise.planDayId))
		.orderBy(asc(plannedExercises.position));
	const currentIndex = ordered.findIndex((item) => item.id === exercise.id);
	const siblingIndex = input.direction === 'up' ? currentIndex - 1 : currentIndex + 1;
	const adjacent = ordered[siblingIndex];
	if (!adjacent) return exercise;
	await db.transaction(async (tx) => {
		await tx
			.update(plannedExercises)
			.set({ position: adjacent.position })
			.where(eq(plannedExercises.id, exercise.id));
		await tx
			.update(plannedExercises)
			.set({ position: exercise.position })
			.where(eq(plannedExercises.id, adjacent.id));
	});
	return { ...exercise, position: adjacent.position };
}

export async function removePlannedExercise(id: string) {
	const exercise = await getActivePlannedExercise(id);
	if (!exercise) throw new Error('Exercise not found in the active plan.');
	await db.delete(plannedExercises).where(eq(plannedExercises.id, id));
	const remaining = await db
		.select({ id: plannedExercises.id })
		.from(plannedExercises)
		.where(eq(plannedExercises.planDayId, exercise.planDayId))
		.orderBy(asc(plannedExercises.position));
	await db.transaction(async (tx) => {
		for (const [position, item] of remaining.entries()) {
			await tx.update(plannedExercises).set({ position }).where(eq(plannedExercises.id, item.id));
		}
	});
	return { id };
}

async function getActivePlanDay(id: string) {
	return (
		await db
			.select({
				id: trainingPlanDays.id,
				planId: trainingPlanDays.planId,
				position: trainingPlanDays.position
			})
			.from(trainingPlanDays)
			.innerJoin(trainingPlans, eq(trainingPlanDays.planId, trainingPlans.id))
			.where(and(eq(trainingPlanDays.id, id), eq(trainingPlans.status, 'active')))
			.limit(1)
	)[0];
}

export async function updatePlanDay(input: typeof updatePlanDaySchema._output) {
	const day = await getActivePlanDay(input.id);
	if (!day) throw new Error('Training day not found in the active plan.');
	await db
		.update(trainingPlanDays)
		.set({ name: input.name, title: input.title, notes: input.notes })
		.where(eq(trainingPlanDays.id, day.id));
	await db
		.update(trainingPlans)
		.set({ updatedAt: nowMs() })
		.where(eq(trainingPlans.id, day.planId));
	return input;
}

export async function movePlanDay(input: typeof movePlanDaySchema._output) {
	const day = await getActivePlanDay(input.id);
	if (!day) throw new Error('Training day not found in the active plan.');
	const ordered = await db
		.select({ id: trainingPlanDays.id, position: trainingPlanDays.position })
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, day.planId))
		.orderBy(asc(trainingPlanDays.position));
	const currentIndex = ordered.findIndex((item) => item.id === day.id);
	const adjacent = ordered[input.direction === 'up' ? currentIndex - 1 : currentIndex + 1];
	if (!adjacent) return day;
	await db.transaction(async (tx) => {
		await tx
			.update(trainingPlanDays)
			.set({ position: adjacent.position })
			.where(eq(trainingPlanDays.id, day.id));
		await tx
			.update(trainingPlanDays)
			.set({ position: day.position })
			.where(eq(trainingPlanDays.id, adjacent.id));
	});
	return { ...day, position: adjacent.position };
}

export async function removePlanDay(id: string) {
	const day = await getActivePlanDay(id);
	if (!day) throw new Error('Training day not found in the active plan.');
	const used = (
		await db
			.select({ id: workoutSessions.id })
			.from(workoutSessions)
			.where(eq(workoutSessions.trainingPlanDayId, day.id))
			.limit(1)
	)[0];
	if (used) throw new Error('This day already has workout history and cannot be removed.');
	const days = await db
		.select({ id: trainingPlanDays.id })
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, day.planId));
	if (days.length <= 1) throw new Error('An active plan must keep at least one training day.');
	await db.delete(trainingPlanDays).where(eq(trainingPlanDays.id, day.id));
	const remaining = await db
		.select({ id: trainingPlanDays.id })
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, day.planId))
		.orderBy(asc(trainingPlanDays.position));
	await db.transaction(async (tx) => {
		for (const [position, item] of remaining.entries()) {
			await tx.update(trainingPlanDays).set({ position }).where(eq(trainingPlanDays.id, item.id));
		}
	});
	return { id };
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
