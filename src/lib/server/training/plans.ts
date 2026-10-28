// Training plan editing. Drafts and the active plan are editable; archived plans are
// read-only so past workouts keep pointing at exactly what was prescribed.
import { and, asc, count, desc, eq, gte, inArray } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	exerciseMuscles,
	exercises,
	muscles,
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
	duplicatePlanSchema,
	linkSupersetSchema,
	movePlanDaySchema,
	movePlannedExerciseSchema,
	updatePlanDaySchema,
	updatePlanSchema,
	updatePlannedExerciseSchema
} from '$lib/schemas/training';
import { UserError } from '$lib/server/errors';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function listPlanSummaries() {
	const plans = db.select().from(trainingPlans).orderBy(desc(trainingPlans.updatedAt)).all();
	const dayCounts = new Map(
		db
			.select({ planId: trainingPlanDays.planId, days: count() })
			.from(trainingPlanDays)
			.groupBy(trainingPlanDays.planId)
			.all()
			.map((row) => [row.planId, row.days])
	);
	const sessionCounts = new Map(
		db
			.select({ planId: workoutSessions.trainingPlanId, sessions: count() })
			.from(workoutSessions)
			.where(eq(workoutSessions.status, 'completed'))
			.groupBy(workoutSessions.trainingPlanId)
			.all()
			.map((row) => [row.planId, row.sessions])
	);
	return plans.map((plan) => ({
		...plan,
		dayCount: dayCounts.get(plan.id) ?? 0,
		completedSessions: sessionCounts.get(plan.id) ?? 0
	}));
}

export async function createPlan(input: typeof createPlanSchema._output) {
	const timestamp = nowMs();
	const plan = {
		id: newId(),
		name: input.name,
		description: null,
		status: input.activate ? 'active' : 'draft',
		scheduleMode: 'sequential',
		startsAt: input.activate ? timestamp : null,
		endsAt: null,
		coachNotes: input.coachNotes,
		createdAt: timestamp,
		updatedAt: timestamp
	};
	const days = Array.from({ length: input.dayCount }, (_, position) => ({
		id: newId(),
		planId: plan.id,
		name: `Day ${position + 1}`,
		title: null,
		position,
		description: null,
		notes: null
	}));
	db.transaction((tx) => {
		if (input.activate) archiveActivePlan(tx, timestamp);
		tx.insert(trainingPlans).values(plan).run();
		tx.insert(trainingPlanDays).values(days).run();
	});
	return plan;
}

/** Copies a plan with its days, exercises and planned sets into a new draft. */
export async function duplicatePlan(input: typeof duplicatePlanSchema._output) {
	const source = requirePlan(input.id);
	const timestamp = nowMs();
	const copy = {
		...source,
		id: newId(),
		name: input.name ?? `${source.name} (copy)`,
		status: 'draft',
		startsAt: null,
		endsAt: null,
		createdAt: timestamp,
		updatedAt: timestamp
	};
	const days = db
		.select()
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, source.id))
		.all();
	const dayIds = days.map((day) => day.id);
	const sourceExercises = dayIds.length
		? db.select().from(plannedExercises).where(inArray(plannedExercises.planDayId, dayIds)).all()
		: [];
	const exerciseIds = sourceExercises.map((exercise) => exercise.id);
	const sourceSets = exerciseIds.length
		? db.select().from(plannedSets).where(inArray(plannedSets.plannedExerciseId, exerciseIds)).all()
		: [];
	const dayMap = new Map(days.map((day) => [day.id, newId()]));
	const exerciseMap = new Map(sourceExercises.map((exercise) => [exercise.id, newId()]));
	db.transaction((tx) => {
		tx.insert(trainingPlans).values(copy).run();
		if (days.length) {
			tx.insert(trainingPlanDays)
				.values(days.map((day) => ({ ...day, id: dayMap.get(day.id)!, planId: copy.id })))
				.run();
		}
		if (sourceExercises.length) {
			tx.insert(plannedExercises)
				.values(
					sourceExercises.map((exercise) => ({
						...exercise,
						id: exerciseMap.get(exercise.id)!,
						planDayId: dayMap.get(exercise.planDayId)!
					}))
				)
				.run();
		}
		if (sourceSets.length) {
			tx.insert(plannedSets)
				.values(
					sourceSets.map((set) => ({
						...set,
						id: newId(),
						plannedExerciseId: exerciseMap.get(set.plannedExerciseId)!
					}))
				)
				.run();
		}
	});
	return copy;
}

export async function getPlanEditor(planId: string) {
	const plan = db.select().from(trainingPlans).where(eq(trainingPlans.id, planId)).get();
	if (!plan) return null;
	const days = db
		.select()
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, plan.id))
		.orderBy(asc(trainingPlanDays.position))
		.all();
	const dayIds = days.map((day) => day.id);
	const rows = dayIds.length
		? db
				.select({
					id: plannedExercises.id,
					planDayId: plannedExercises.planDayId,
					exerciseId: plannedExercises.exerciseId,
					position: plannedExercises.position,
					restSeconds: plannedExercises.restSeconds,
					targetRir: plannedExercises.targetRir,
					notes: plannedExercises.notes,
					supersetGroup: plannedExercises.supersetGroup,
					name: exercises.name,
					equipmentCategory: exercises.equipmentCategory,
					measure: exercises.measure
				})
				.from(plannedExercises)
				.innerJoin(exercises, eq(plannedExercises.exerciseId, exercises.id))
				.where(inArray(plannedExercises.planDayId, dayIds))
				.orderBy(asc(plannedExercises.position))
				.all()
		: [];
	const sets = rows.length
		? db
				.select()
				.from(plannedSets)
				.where(
					inArray(
						plannedSets.plannedExerciseId,
						rows.map((row) => row.id)
					)
				)
				.orderBy(asc(plannedSets.position))
				.all()
		: [];
	const primaryMuscles = rows.length
		? db
				.select({ exerciseId: exerciseMuscles.exerciseId, name: muscles.name })
				.from(exerciseMuscles)
				.innerJoin(muscles, eq(exerciseMuscles.muscleId, muscles.id))
				.where(
					and(
						inArray(
							exerciseMuscles.exerciseId,
							rows.map((row) => row.exerciseId)
						),
						eq(exerciseMuscles.role, 'primary')
					)
				)
				.all()
		: [];
	return {
		plan: { ...plan, editable: plan.status !== 'archived' },
		days: days.map((day) => ({
			...day,
			exercises: rows
				.filter((row) => row.planDayId === day.id)
				.map((row) => {
					const exerciseSets = sets.filter((set) => set.plannedExerciseId === row.id);
					return {
						...row,
						primaryMuscles: primaryMuscles
							.filter((muscle) => muscle.exerciseId === row.exerciseId)
							.map((muscle) => muscle.name),
						setCount: exerciseSets.length,
						minReps: exerciseSets[0]?.minReps ?? null,
						maxReps: exerciseSets[0]?.maxReps ?? null,
						durationSeconds: exerciseSets[0]?.targetDurationSeconds ?? null
					};
				})
		}))
	};
}

export async function updatePlan(input: typeof updatePlanSchema._output) {
	requireEditablePlan(input.id);
	db.update(trainingPlans)
		.set({
			name: input.name,
			description: input.description,
			coachNotes: input.coachNotes,
			updatedAt: nowMs()
		})
		.where(eq(trainingPlans.id, input.id))
		.run();
	return input;
}

export async function activatePlan(id: string) {
	const plan = requirePlan(id);
	if (plan.status === 'active') return plan;
	const timestamp = nowMs();
	db.transaction((tx) => {
		archiveActivePlan(tx, timestamp);
		tx.update(trainingPlans)
			.set({ status: 'active', startsAt: timestamp, endsAt: null, updatedAt: timestamp })
			.where(eq(trainingPlans.id, id))
			.run();
	});
	return { ...plan, status: 'active' };
}

export async function archivePlan(id: string) {
	requirePlan(id);
	const timestamp = nowMs();
	db.update(trainingPlans)
		.set({ status: 'archived', endsAt: timestamp, updatedAt: timestamp })
		.where(eq(trainingPlans.id, id))
		.run();
	return { id, status: 'archived' as const };
}

export async function addPlanDay(input: typeof addPlanDaySchema._output) {
	requireEditablePlan(input.planId);
	const last = db
		.select({ position: trainingPlanDays.position })
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, input.planId))
		.orderBy(desc(trainingPlanDays.position))
		.get();
	const position = (last?.position ?? -1) + 1;
	const day = {
		id: newId(),
		planId: input.planId,
		name: input.name ?? `Day ${position + 1}`,
		title: null,
		position,
		description: null,
		notes: null
	};
	db.transaction((tx) => {
		tx.insert(trainingPlanDays).values(day).run();
		touchPlan(tx, input.planId);
	});
	return day;
}

export async function updatePlanDay(input: typeof updatePlanDaySchema._output) {
	const day = requireEditableDay(input.id);
	db.transaction((tx) => {
		tx.update(trainingPlanDays)
			.set({ name: input.name, title: input.title, notes: input.notes })
			.where(eq(trainingPlanDays.id, day.id))
			.run();
		touchPlan(tx, day.planId);
	});
	return input;
}

export async function movePlanDay(input: typeof movePlanDaySchema._output) {
	const day = requireEditableDay(input.id);
	const ordered = db
		.select({ id: trainingPlanDays.id, position: trainingPlanDays.position })
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, day.planId))
		.orderBy(asc(trainingPlanDays.position))
		.all();
	const index = ordered.findIndex((item) => item.id === day.id);
	const adjacent = ordered[input.direction === 'up' ? index - 1 : index + 1];
	if (!adjacent) return day;
	db.transaction((tx) => {
		tx.update(trainingPlanDays)
			.set({ position: adjacent.position })
			.where(eq(trainingPlanDays.id, day.id))
			.run();
		tx.update(trainingPlanDays)
			.set({ position: day.position })
			.where(eq(trainingPlanDays.id, adjacent.id))
			.run();
		touchPlan(tx, day.planId);
	});
	return { ...day, position: adjacent.position };
}

export async function removePlanDay(id: string) {
	const day = requireEditableDay(id);
	const used = db
		.select({ id: workoutSessions.id })
		.from(workoutSessions)
		.where(eq(workoutSessions.trainingPlanDayId, day.id))
		.get();
	if (used) throw new UserError('This day already has workout history and cannot be removed.');
	const days = db
		.select({ id: trainingPlanDays.id })
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, day.planId))
		.orderBy(asc(trainingPlanDays.position))
		.all();
	if (days.length <= 1) throw new UserError('A plan needs at least one training day.');
	db.transaction((tx) => {
		tx.delete(trainingPlanDays).where(eq(trainingPlanDays.id, day.id)).run();
		const remaining = days.filter((item) => item.id !== day.id);
		for (const [position, item] of remaining.entries()) {
			tx.update(trainingPlanDays).set({ position }).where(eq(trainingPlanDays.id, item.id)).run();
		}
		touchPlan(tx, day.planId);
	});
	return { id };
}

export async function addPlanExercise(input: typeof addPlanExerciseSchema._output) {
	const day = requireEditableDay(input.planDayId);
	const exercise = db.select().from(exercises).where(eq(exercises.id, input.exerciseId)).get();
	if (!exercise || exercise.active !== 1) throw new UserError('Choose an active exercise.');
	requireMatchingTarget(exercise, input);
	const last = db
		.select({ position: plannedExercises.position })
		.from(plannedExercises)
		.where(eq(plannedExercises.planDayId, day.id))
		.orderBy(desc(plannedExercises.position))
		.get();
	const plannedExercise = {
		id: newId(),
		planDayId: day.id,
		exerciseId: exercise.id,
		exerciseVariantId: null,
		position: (last?.position ?? -1) + 1,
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
	db.transaction((tx) => {
		tx.insert(plannedExercises).values(plannedExercise).run();
		insertPlannedSets(tx, plannedExercise.id, 0, input.setCount, input);
		touchPlan(tx, day.planId);
	});
	return plannedExercise;
}

/** Updates targets in place so existing planned-set ids stay stable for workout history. */
export async function updatePlannedExercise(input: typeof updatePlannedExerciseSchema._output) {
	const planned = requireEditablePlannedExercise(input.id);
	const existing = db
		.select({ id: plannedSets.id, position: plannedSets.position })
		.from(plannedSets)
		.where(eq(plannedSets.plannedExerciseId, planned.id))
		.orderBy(asc(plannedSets.position))
		.all();
	const exercise = db
		.select({ name: exercises.name, measure: exercises.measure })
		.from(exercises)
		.where(eq(exercises.id, planned.exerciseId))
		.get();
	if (exercise) requireMatchingTarget(exercise, input);
	db.transaction((tx) => {
		tx.update(plannedExercises)
			.set({ restSeconds: input.restSeconds, targetRir: input.targetRir, notes: input.notes })
			.where(eq(plannedExercises.id, planned.id))
			.run();
		tx.update(plannedSets)
			.set({
				minReps: input.minReps,
				maxReps: input.maxReps,
				targetDurationSeconds: input.durationSeconds,
				rir: input.targetRir
			})
			.where(eq(plannedSets.plannedExerciseId, planned.id))
			.run();
		if (existing.length > input.setCount) {
			tx.delete(plannedSets)
				.where(
					and(
						eq(plannedSets.plannedExerciseId, planned.id),
						gte(plannedSets.position, input.setCount)
					)
				)
				.run();
		} else if (existing.length < input.setCount) {
			insertPlannedSets(tx, planned.id, existing.length, input.setCount, input);
		}
		touchPlan(tx, planned.planId);
	});
	return input;
}

/**
 * Supersets: linking joins an exercise with the next one of its day, so a workout goes
 * back and forth between them and rests after each round. Unlinking takes it out, and
 * breaks up a superset left with one exercise.
 */
export async function linkSuperset(input: typeof linkSupersetSchema._output) {
	const planned = requireEditablePlannedExercise(input.id);
	const day = db
		.select({
			id: plannedExercises.id,
			position: plannedExercises.position,
			supersetGroup: plannedExercises.supersetGroup
		})
		.from(plannedExercises)
		.where(eq(plannedExercises.planDayId, planned.planDayId))
		.orderBy(asc(plannedExercises.position))
		.all();
	const index = day.findIndex((item) => item.id === planned.id);
	const current = day[index];
	db.transaction((tx) => {
		const setGroup = (ids: string[], group: string | null) =>
			tx
				.update(plannedExercises)
				.set({ supersetGroup: group })
				.where(inArray(plannedExercises.id, ids))
				.run();
		if (input.linked) {
			const next = day[index + 1];
			if (!next) throw new UserError('Add another exercise after this one to superset it.');
			const group = current.supersetGroup ?? next.supersetGroup ?? newId();
			// Joining two supersets makes them one.
			const merged = day.filter(
				(item) =>
					item.supersetGroup !== null &&
					(item.supersetGroup === current.supersetGroup ||
						item.supersetGroup === next.supersetGroup)
			);
			setGroup([current.id, next.id, ...merged.map((item) => item.id)], group);
		} else if (current.supersetGroup) {
			setGroup([current.id], null);
			const left = day.filter(
				(item) => item.id !== current.id && item.supersetGroup === current.supersetGroup
			);
			if (left.length < 2)
				setGroup(
					left.map((item) => item.id),
					null
				);
		}
		touchPlan(tx, planned.planId);
	});
	return { id: planned.id, linked: input.linked };
}

export async function movePlannedExercise(input: typeof movePlannedExerciseSchema._output) {
	const planned = requireEditablePlannedExercise(input.id);
	const ordered = db
		.select({ id: plannedExercises.id, position: plannedExercises.position })
		.from(plannedExercises)
		.where(eq(plannedExercises.planDayId, planned.planDayId))
		.orderBy(asc(plannedExercises.position))
		.all();
	const index = ordered.findIndex((item) => item.id === planned.id);
	const adjacent = ordered[input.direction === 'up' ? index - 1 : index + 1];
	if (!adjacent) return planned;
	db.transaction((tx) => {
		tx.update(plannedExercises)
			.set({ position: adjacent.position })
			.where(eq(plannedExercises.id, planned.id))
			.run();
		tx.update(plannedExercises)
			.set({ position: planned.position })
			.where(eq(plannedExercises.id, adjacent.id))
			.run();
		touchPlan(tx, planned.planId);
	});
	return { ...planned, position: adjacent.position };
}

export async function removePlannedExercise(id: string) {
	const planned = requireEditablePlannedExercise(id);
	const day = db
		.select({ id: plannedExercises.id, supersetGroup: plannedExercises.supersetGroup })
		.from(plannedExercises)
		.where(eq(plannedExercises.planDayId, planned.planDayId))
		.orderBy(asc(plannedExercises.position))
		.all();
	const removed = day.find((item) => item.id === id);
	const remaining = day.filter((item) => item.id !== id);
	// A superset left with one exercise is no superset.
	const partners = remaining.filter(
		(item) => removed?.supersetGroup && item.supersetGroup === removed.supersetGroup
	);
	db.transaction((tx) => {
		tx.delete(plannedExercises).where(eq(plannedExercises.id, id)).run();
		for (const [position, item] of remaining.entries()) {
			tx.update(plannedExercises)
				.set({
					position,
					...(partners.length === 1 && partners[0].id === item.id ? { supersetGroup: null } : {})
				})
				.where(eq(plannedExercises.id, item.id))
				.run();
		}
		touchPlan(tx, planned.planId);
	});
	return { id };
}

type TargetAmount = {
	minReps: number | null;
	maxReps: number | null;
	durationSeconds: number | null;
	targetRir: number | null;
};

/** Timed exercises take a duration per set; everything else takes a rep range. */
function requireMatchingTarget(exercise: { name: string; measure: string }, target: TargetAmount) {
	const timed = exercise.measure === 'duration';
	if (timed && target.durationSeconds === null) {
		throw new UserError(`${exercise.name} is timed. Set a duration per set instead of reps.`);
	}
	if (!timed && target.durationSeconds !== null) {
		throw new UserError(
			`${exercise.name} is counted in reps. Set a rep range instead of a duration.`
		);
	}
}

function insertPlannedSets(
	tx: Transaction,
	plannedExerciseId: string,
	from: number,
	to: number,
	target: TargetAmount
) {
	if (to <= from) return;
	tx.insert(plannedSets)
		.values(
			Array.from({ length: to - from }, (_, index) => ({
				id: newId(),
				plannedExerciseId,
				position: from + index,
				type: 'working',
				minReps: target.minReps,
				maxReps: target.maxReps,
				targetWeightG: null,
				targetDurationSeconds: target.durationSeconds,
				rir: target.targetRir,
				rpeX10: null,
				notes: null
			}))
		)
		.run();
}

function archiveActivePlan(tx: Transaction, timestamp: number) {
	tx.update(trainingPlans)
		.set({ status: 'archived', endsAt: timestamp, updatedAt: timestamp })
		.where(eq(trainingPlans.status, 'active'))
		.run();
}

function touchPlan(tx: Transaction, planId: string) {
	tx.update(trainingPlans).set({ updatedAt: nowMs() }).where(eq(trainingPlans.id, planId)).run();
}

function requirePlan(id: string) {
	const plan = db.select().from(trainingPlans).where(eq(trainingPlans.id, id)).get();
	if (!plan) throw new UserError('Plan not found.');
	return plan;
}

function requireEditablePlan(id: string) {
	const plan = requirePlan(id);
	if (plan.status === 'archived') {
		throw new UserError('Archived plans are read-only. Duplicate it to make changes.');
	}
	return plan;
}

function requireEditableDay(id: string) {
	const day = db
		.select({
			id: trainingPlanDays.id,
			planId: trainingPlanDays.planId,
			position: trainingPlanDays.position
		})
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.id, id))
		.get();
	if (!day) throw new UserError('Training day not found.');
	requireEditablePlan(day.planId);
	return day;
}

function requireEditablePlannedExercise(id: string) {
	const planned = db
		.select({
			id: plannedExercises.id,
			planDayId: plannedExercises.planDayId,
			exerciseId: plannedExercises.exerciseId,
			position: plannedExercises.position,
			planId: trainingPlanDays.planId
		})
		.from(plannedExercises)
		.innerJoin(trainingPlanDays, eq(plannedExercises.planDayId, trainingPlanDays.id))
		.where(eq(plannedExercises.id, id))
		.get();
	if (!planned) throw new UserError('Exercise not found in this plan.');
	requireEditablePlan(planned.planId);
	return planned;
}

/** The current plan with each day's exercise count, for starting a workout. */
export async function getActivePlanOverview() {
	const plan = db.select().from(trainingPlans).where(eq(trainingPlans.status, 'active')).get();
	if (!plan) return null;
	const days = db
		.select({
			id: trainingPlanDays.id,
			name: trainingPlanDays.name,
			title: trainingPlanDays.title,
			position: trainingPlanDays.position
		})
		.from(trainingPlanDays)
		.where(eq(trainingPlanDays.planId, plan.id))
		.orderBy(asc(trainingPlanDays.position))
		.all();
	const counts = new Map(
		days.length
			? db
					.select({ dayId: plannedExercises.planDayId, exercises: count() })
					.from(plannedExercises)
					.where(
						inArray(
							plannedExercises.planDayId,
							days.map((day) => day.id)
						)
					)
					.groupBy(plannedExercises.planDayId)
					.all()
					.map((row) => [row.dayId, row.exercises])
			: []
	);
	// Weekday each day is scheduled on (0 = Sunday), only when the plan follows a weekly schedule.
	const weekdays = new Map(
		plan.scheduleMode === 'weekly'
			? db
					.select({ dayId: planScheduleSlots.planDayId, weekday: planScheduleSlots.weekday })
					.from(planScheduleSlots)
					.where(eq(planScheduleSlots.planId, plan.id))
					.all()
					.map((slot) => [slot.dayId, slot.weekday])
			: []
	);
	return {
		plan: { id: plan.id, name: plan.name, scheduleMode: plan.scheduleMode },
		days: days.map((day) => ({
			...day,
			exerciseCount: counts.get(day.id) ?? 0,
			weekday: weekdays.get(day.id) ?? null
		}))
	};
}
