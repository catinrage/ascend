// Home workouts: exercises done at home on an off-gym day, outside the training plan.
// Starting one lives next to the gym start in ./service.ts; the rest of the flow (adding
// exercises, logging sets, finishing) is shared with gym workouts.
import { and, asc, count, desc, eq, inArray, max } from 'drizzle-orm';
import { db } from '$lib/core/runtime';
import {
	exercises,
	workoutSessionExercises,
	workoutSessions,
	workoutSets
} from '$lib/core/db/schema';

/** The owner's home routine, offered for quick adding next to what was done at home before. */
export const HOME_STARTER_LIBRARY_IDS = [
	'fedb:Plank',
	'fedb:Dead_Bug',
	'ascend:bird-dog',
	'ascend:glute-bridge',
	'fedb:Bodyweight_Squat',
	'ascend:bodyweight-lunge',
	'ascend:wall-push-up',
	'ascend:knee-push-up',
	'ascend:doorway-chest-stretch',
	'ascend:anterior-shoulder-stretch',
	'ascend:scapular-retraction'
];

const SUGGESTION_LIMIT = 12;

/**
 * Exercise ids to offer for one-tap adding in a home workout: exercises done at home
 * before, most recent first, then the rest of the starter routine. Exercises already in
 * the workout are left out.
 */
export function homeExerciseSuggestions(sessionId: string): string[] {
	const lastDoneAt = max(workoutSessions.startedAt);
	const recent = db
		.select({ id: workoutSessionExercises.exerciseId })
		.from(workoutSessionExercises)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.innerJoin(workoutSets, eq(workoutSets.sessionExerciseId, workoutSessionExercises.id))
		.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
		.where(
			and(
				eq(workoutSessions.kind, 'home'),
				eq(workoutSessions.status, 'completed'),
				eq(exercises.active, 1)
			)
		)
		.groupBy(workoutSessionExercises.exerciseId)
		.orderBy(desc(lastDoneAt))
		.all();
	const starters = db
		.select({ id: exercises.id, libraryId: exercises.libraryId })
		.from(exercises)
		.where(and(inArray(exercises.libraryId, HOME_STARTER_LIBRARY_IDS), eq(exercises.active, 1)))
		.all()
		.sort(
			(a, b) =>
				HOME_STARTER_LIBRARY_IDS.indexOf(a.libraryId ?? '') -
				HOME_STARTER_LIBRARY_IDS.indexOf(b.libraryId ?? '')
		);
	const inWorkout = new Set(
		db
			.select({ id: workoutSessionExercises.exerciseId })
			.from(workoutSessionExercises)
			.where(eq(workoutSessionExercises.sessionId, sessionId))
			.all()
			.map((row) => row.id)
	);
	const ids = new Set([...recent, ...starters].map((row) => row.id));
	return [...ids].filter((id) => !inWorkout.has(id)).slice(0, SUGGESTION_LIMIT);
}

/** The latest finished home workout with the exercises that were logged, for Today. */
export function getLastHomeWorkout() {
	const session = db
		.select({ id: workoutSessions.id, endedAt: workoutSessions.endedAt })
		.from(workoutSessions)
		.where(and(eq(workoutSessions.kind, 'home'), eq(workoutSessions.status, 'completed')))
		.orderBy(desc(workoutSessions.endedAt))
		.limit(1)
		.get();
	if (!session?.endedAt) return null;
	const logged = db
		.select({ name: exercises.name, sets: count(workoutSets.id) })
		.from(workoutSessionExercises)
		.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
		.innerJoin(workoutSets, eq(workoutSets.sessionExerciseId, workoutSessionExercises.id))
		.where(eq(workoutSessionExercises.sessionId, session.id))
		.groupBy(workoutSessionExercises.id)
		.orderBy(asc(workoutSessionExercises.position))
		.all();
	return {
		id: session.id,
		endedAt: session.endedAt,
		exerciseNames: logged.map((row) => row.name),
		setCount: logged.reduce((total, row) => total + row.sets, 0)
	};
}
