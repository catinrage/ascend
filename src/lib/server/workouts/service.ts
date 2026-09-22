import { desc, eq, and, gte, lte } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	bodyWeightEntries,
	goals,
	nutritionEntries,
	nutritionTargets,
	trainingPlanDays,
	trainingPlans,
	workoutSessions,
	plannedExercises
} from '$lib/server/db/schema';
import { sevenDayAverage } from '$lib/domain/body';
import { orderDaysByPosition, resolveSequentialDay, resolveWeeklyDay } from '$lib/domain/schedule';

export async function getActivePlan() {
	const rows = await db.select().from(trainingPlans).where(eq(trainingPlans.status, 'active'));
	return rows[0] ?? null;
}

export async function getPlanDays(planId: string) {
	return db.select().from(trainingPlanDays).where(eq(trainingPlanDays.planId, planId));
}

export async function getLastCompletedSession() {
	const rows = await db
		.select()
		.from(workoutSessions)
		.where(eq(workoutSessions.status, 'completed'))
		.orderBy(desc(workoutSessions.endedAt))
		.limit(1);
	return rows[0] ?? null;
}

export async function getActiveWorkout() {
	const rows = await db
		.select()
		.from(workoutSessions)
		.where(eq(workoutSessions.status, 'active'))
		.orderBy(desc(workoutSessions.startedAt))
		.limit(1);
	return rows[0] ?? null;
}

export async function resolveToday() {
	const plan = await getActivePlan();
	const lastSession = await getLastCompletedSession();
	const activeWorkout = await getActiveWorkout();

	let nextDay: { id: string; name: string | null; title: string | null } | null = null;

	if (plan) {
		const days = await getPlanDays(plan.id);
		const orderedIds = orderDaysByPosition(days.map((d) => ({ id: d.id, position: d.position })));
		if (plan.scheduleMode === 'weekly') {
			const { planScheduleSlots } = await import('$lib/server/db/schema');
			const slots = await db
				.select()
				.from(planScheduleSlots)
				.where(eq(planScheduleSlots.planId, plan.id));
			const weekday = new Date().getDay();
			const dayId =
				resolveWeeklyDay(slots, weekday) ??
				resolveSequentialDay(orderedIds, lastSession?.trainingPlanDayId ?? null);
			const found = days.find((d) => d.id === dayId);
			if (found) nextDay = { id: found.id, name: found.name, title: found.title };
		} else {
			const dayId = resolveSequentialDay(orderedIds, lastSession?.trainingPlanDayId ?? null);
			const found = days.find((d) => d.id === dayId);
			if (found) nextDay = { id: found.id, name: found.name, title: found.title };
		}

		if (nextDay) {
			const exercises = await db
				.select()
				.from(plannedExercises)
				.where(eq(plannedExercises.planDayId, nextDay.id));
			const count = exercises.length;
			return {
				plan: { id: plan.id, name: plan.name, scheduleMode: plan.scheduleMode },
				nextDay: { ...nextDay, exerciseCount: count },
				lastSession: lastSession
					? {
							id: lastSession.id,
							endedAt: lastSession.endedAt,
							status: lastSession.status
						}
					: null,
				activeWorkout: activeWorkout
					? { id: activeWorkout.id, startedAt: activeWorkout.startedAt }
					: null
			};
		}
	}

	return {
		plan: plan ? { id: plan.id, name: plan.name, scheduleMode: plan.scheduleMode } : null,
		nextDay,
		lastSession: lastSession
			? { id: lastSession.id, endedAt: lastSession.endedAt, status: lastSession.status }
			: null,
		activeWorkout: activeWorkout
			? { id: activeWorkout.id, startedAt: activeWorkout.startedAt }
			: null
	};
}

export async function getBodyOverview() {
	const weights = await db
		.select()
		.from(bodyWeightEntries)
		.orderBy(desc(bodyWeightEntries.measuredAt))
		.limit(60);
	const latest = weights[0] ?? null;
	const points = weights.map((w) => ({ measuredAt: w.measuredAt, weightG: w.weightG }));
	const avg7 = latest ? sevenDayAverage(points, Date.now()) : null;
	const activeGoals = await db.select().from(goals).where(eq(goals.status, 'active')).limit(5);
	const bodyGoal = activeGoals.find((g) => g.type === 'bodyweight') ?? null;
	return {
		latest: latest ? { weightG: latest.weightG, measuredAt: latest.measuredAt } : null,
		avg7,
		goal: bodyGoal
			? {
					id: bodyGoal.id,
					name: bodyGoal.name,
					targetValue: bodyGoal.targetValue,
					unit: bodyGoal.unit
				}
			: null
	};
}

export async function getNutritionDay(dateMs: number) {
	const start = new Date(dateMs);
	start.setHours(0, 0, 0, 0);
	const end = new Date(start.getTime() + 24 * 3600 * 1000);
	const entries = await db
		.select()
		.from(nutritionEntries)
		.where(
			and(
				gte(nutritionEntries.consumedAt, start.getTime()),
				lte(nutritionEntries.consumedAt, end.getTime() - 1)
			)
		);
	const totals = entries.reduce(
		(acc, e) => ({
			calories: acc.calories + (e.calories ?? 0),
			proteinX10: acc.proteinX10 + (e.proteinX10 ?? 0),
			carbsX10: acc.carbsX10 + (e.carbsX10 ?? 0),
			fatX10: acc.fatX10 + (e.fatX10 ?? 0)
		}),
		{ calories: 0, proteinX10: 0, carbsX10: 0, fatX10: 0 }
	);
	const targets = await db
		.select()
		.from(nutritionTargets)
		.orderBy(desc(nutritionTargets.startsAt))
		.limit(1);
	return { entries: entries.length, totals, target: targets[0] ?? null };
}

export async function getToday() {
	const [resolution, body, nutrition] = await Promise.all([
		resolveToday(),
		getBodyOverview(),
		getNutritionDay(Date.now())
	]);
	return { ...resolution, body, nutrition, now: Date.now() };
}
