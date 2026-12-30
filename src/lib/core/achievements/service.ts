import { and, asc, count, eq } from 'drizzle-orm';
import { db } from '$lib/core/runtime';
import { habitData } from '$lib/core/habits/service';
import { habitStats, localDay } from '$lib/domain/habits';
import { habitReport } from '$lib/domain/habit-report';
import { habitZone } from '$lib/schemas/habits';
import {
	bodyWeightEntries,
	exercises,
	goals,
	trainingPlanDays,
	trainingPlans,
	workoutSessionExercises,
	workoutSessions,
	workoutSets
} from '$lib/core/db/schema';
import {
	achievements,
	type AchievementExercise,
	type AchievementSession
} from '$lib/domain/achievements';
import { parseBouts } from '$lib/domain/set-entry';
import { sidesOf } from '$lib/domain/sides';

/** Workouts a week that keep the streak: a consistency goal, else the plan's days, else 3. */
async function weeklyTarget() {
	const goal = (
		await db
			.select({ targetValue: goals.targetValue })
			.from(goals)
			.where(and(eq(goals.type, 'consistency'), eq(goals.status, 'active')))
			.limit(1)
	)[0];
	if (goal) return goal.targetValue;
	const plan = (
		await db
			.select({ days: count(trainingPlanDays.id) })
			.from(trainingPlans)
			.innerJoin(trainingPlanDays, eq(trainingPlanDays.planId, trainingPlans.id))
			.where(eq(trainingPlans.status, 'active'))
			.groupBy(trainingPlans.id)
			.limit(1)
	)[0];
	return plan?.days || 3;
}

/** Every finished workout with its exercises and sets, in the order they were done. */
async function completedSessions(): Promise<AchievementSession[]> {
	const sessions = await db
		.select({
			id: workoutSessions.id,
			kind: workoutSessions.kind,
			startedAt: workoutSessions.startedAt,
			endedAt: workoutSessions.endedAt,
			planDayId: workoutSessions.trainingPlanDayId,
			warmupStartedAt: workoutSessions.warmupStartedAt,
			warmupEndedAt: workoutSessions.warmupEndedAt,
			bodyWeightG: workoutSessions.bodyWeightG
		})
		.from(workoutSessions)
		.where(eq(workoutSessions.status, 'completed'))
		.orderBy(asc(workoutSessions.startedAt));
	const exerciseRows = await db
		.select({
			id: workoutSessionExercises.id,
			sessionId: workoutSessionExercises.sessionId,
			exerciseId: workoutSessionExercises.exerciseId,
			isSkipped: workoutSessionExercises.isSkipped,
			name: exercises.name,
			loadType: exercises.loadType
		})
		.from(workoutSessionExercises)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
		.where(eq(workoutSessions.status, 'completed'))
		.orderBy(asc(workoutSessionExercises.position));
	const setRows = await db
		.select({
			sessionExerciseId: workoutSets.sessionExerciseId,
			type: workoutSets.type,
			reps: workoutSets.reps,
			durationSeconds: workoutSets.durationSeconds,
			boutsJson: workoutSets.boutsJson,
			displayWeightG: workoutSets.displayWeightG,
			bodyWeightGSnapshot: workoutSets.bodyWeightGSnapshot,
			weightLeftG: workoutSets.weightLeftG,
			weightRightG: workoutSets.weightRightG,
			repsLeft: workoutSets.repsLeft,
			repsRight: workoutSets.repsRight,
			durationLeftSeconds: workoutSets.durationLeftSeconds,
			durationRightSeconds: workoutSets.durationRightSeconds
		})
		.from(workoutSets)
		.innerJoin(
			workoutSessionExercises,
			eq(workoutSets.sessionExerciseId, workoutSessionExercises.id)
		)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.where(eq(workoutSessions.status, 'completed'))
		.orderBy(asc(workoutSets.position));

	const setsByExercise = new Map<string, AchievementExercise['sets']>();
	for (const row of setRows) {
		const sets = setsByExercise.get(row.sessionExerciseId) ?? [];
		sets.push({
			type: row.type,
			reps: row.reps,
			durationSeconds: row.durationSeconds,
			bouts: parseBouts(row.boutsJson),
			displayWeightG: row.displayWeightG,
			bodyWeightGSnapshot: row.bodyWeightGSnapshot,
			sides: sidesOf(row)
		});
		setsByExercise.set(row.sessionExerciseId, sets);
	}
	const exercisesBySession = new Map<string, AchievementExercise[]>();
	for (const row of exerciseRows) {
		const list = exercisesBySession.get(row.sessionId) ?? [];
		list.push({
			exerciseId: row.exerciseId,
			name: row.name,
			loadType: row.loadType,
			isSkipped: row.isSkipped === 1,
			sets: setsByExercise.get(row.id) ?? []
		});
		exercisesBySession.set(row.sessionId, list);
	}
	return sessions.map(({ warmupStartedAt, warmupEndedAt, ...session }) => ({
		...session,
		warmedUp: warmupStartedAt !== null && warmupEndedAt !== null,
		exercises: exercisesBySession.get(session.id) ?? []
	}));
}

/** Badges, streak and level, with days and weeks counted in the owner's time zone. */
export async function getAchievements(timeZone: string, now = Date.now()) {
	const [sessions, weighIns, target] = await Promise.all([
		completedSessions(),
		db
			.select({ measuredAt: bodyWeightEntries.measuredAt, weightG: bodyWeightEntries.weightG })
			.from(bodyWeightEntries),
		weeklyTarget()
	]);
	const zone = habitZone.safeParse(timeZone).data ?? 'UTC';
	const today = localDay(zone, now);
	const { histories, activity } = await habitData(zone);
	const report = habitReport(
		histories.map((h) => habitStats(h, today, activity)),
		today,
		activity
	);
	const result = achievements({
		sessions,
		weighIns,
		weeklyTarget: target,
		timeZone,
		now,
		habitXp: report.dailyXp
	});
	result.badges.push(...report.badges);
	return result;
}

/** What one workout earned: XP, records, badges and any level reached. */
export async function getSessionRewards(sessionId: string, timeZone: string) {
	const result = await getAchievements(timeZone);
	const rewards = result.sessions[sessionId];
	if (!rewards) return null;
	return {
		...rewards,
		badges: result.badges.filter((badge) => rewards.badgeIds.includes(badge.id))
	};
}
