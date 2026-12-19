// Changes to the running workout itself: the warm-up step, exercises added on the day, and
// replacing an exercise (before or after sets were logged). Set logging lives in ./service.ts.
import { and, count, eq, gt, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	exercises,
	workoutSessionExercises,
	workoutSessions,
	workoutSets
} from '$lib/server/db/schema';
import { UserError } from '$lib/server/errors';
import { getActiveWorkout } from './service';
import type {
	addWorkoutExerciseSchema,
	removeWorkoutExerciseSchema,
	substituteWorkoutExerciseSchema,
	warmupActionSchema
} from '$lib/schemas/training';

async function requireActiveWorkout(action: string) {
	const session = await getActiveWorkout();
	if (!session) throw new UserError(`Start a workout before ${action}.`);
	return session;
}

function getSessionById(id: string) {
	return db.select().from(workoutSessions).where(eq(workoutSessions.id, id)).get() ?? null;
}

async function requireTargetSession(sessionId: string | undefined, action: string) {
	const session = sessionId ? getSessionById(sessionId) : await getActiveWorkout();
	if (!session) throw new UserError(`Start a workout before ${action}.`);
	return session;
}

function requireSessionExercise(sessionId: string, id: string) {
	const row = db
		.select()
		.from(workoutSessionExercises)
		.where(
			and(eq(workoutSessionExercises.id, id), eq(workoutSessionExercises.sessionId, sessionId))
		)
		.get();
	if (!row) throw new UserError('Exercise not found in this workout.');
	return row;
}

function requireActiveExercise(id: string) {
	const exercise = db
		.select({ id: exercises.id })
		.from(exercises)
		.where(and(eq(exercises.id, id), eq(exercises.active, 1)))
		.get();
	if (!exercise) throw new UserError('That exercise is not available.');
	return exercise;
}

function loggedSetCount(sessionExerciseId: string) {
	return (
		db
			.select({ value: count() })
			.from(workoutSets)
			.where(eq(workoutSets.sessionExerciseId, sessionExerciseId))
			.get()?.value ?? 0
	);
}

/** Starts, finishes or skips the warm-up that opens every workout. */
export async function updateWarmup(input: typeof warmupActionSchema._output) {
	const session = await requireTargetSession(input.sessionId, 'warming up');
	if (input.action === 'start' && session.warmupStartedAt !== null) {
		return { id: session.id, warmupStartedAt: session.warmupStartedAt };
	}
	if (session.warmupEndedAt !== null) {
		if (
			(input.action === 'finish' && session.warmupStartedAt !== null) ||
			(input.action === 'skip' && session.warmupStartedAt === null) ||
			input.at !== undefined
		) {
			return {
				id: session.id,
				warmupStartedAt: session.warmupStartedAt,
				warmupEndedAt: session.warmupEndedAt
			};
		}
		throw new UserError('The warm-up is already done.');
	}
	const at = input.at ?? Date.now();
	const changes =
		input.action === 'start'
			? { warmupStartedAt: session.warmupStartedAt ?? at }
			: input.action === 'finish'
				? { warmupEndedAt: at }
				: { warmupStartedAt: null, warmupEndedAt: at };
	db.update(workoutSessions)
		.set({ ...changes, updatedAt: Date.now() })
		.where(eq(workoutSessions.id, session.id))
		.run();
	return { id: session.id, ...changes };
}

/**
 * Adds an exercise that is not in the plan (an extra plank at the end) to the workout. A
 * home workout is built entirely this way.
 */
export async function addWorkoutExercise(input: typeof addWorkoutExerciseSchema._output) {
	if (input.id) {
		const existing = db
			.select()
			.from(workoutSessionExercises)
			.where(eq(workoutSessionExercises.id, input.id))
			.get();
		if (existing) return existing;
	}
	const session = await requireTargetSession(input.sessionId, 'adding exercises');
	const exercise = requireActiveExercise(input.exerciseId);
	const last = db
		.select({ position: sql<number>`max(${workoutSessionExercises.position})` })
		.from(workoutSessionExercises)
		.where(eq(workoutSessionExercises.sessionId, session.id))
		.get();
	const row = {
		id: input.id ?? crypto.randomUUID(),
		sessionId: session.id,
		plannedExerciseId: null,
		exerciseId: exercise.id,
		exerciseVariantId: null,
		position: (last?.position ?? -1) + 1,
		startedAt: null,
		endedAt: null,
		substitutedForExerciseId: null,
		substitutionReason: null,
		painLevel: null,
		notes: null,
		isSkipped: 0,
		skipReason: null,
		continuedFromId: null
	};
	db.insert(workoutSessionExercises).values(row).run();
	return row;
}

/** Removes an exercise added on the day by mistake. Planned exercises are skipped instead. */
export async function removeWorkoutExercise(input: typeof removeWorkoutExerciseSchema._output) {
	const session = input.sessionId
		? getSessionById(input.sessionId)
		: await requireActiveWorkout('changing exercises');
	if (!session) return { id: input.sessionExerciseId };
	const row = db
		.select()
		.from(workoutSessionExercises)
		.where(
			and(
				eq(workoutSessionExercises.id, input.sessionExerciseId),
				eq(workoutSessionExercises.sessionId, session.id)
			)
		)
		.get();
	if (!row) return { id: input.sessionExerciseId };
	if (row.plannedExerciseId !== null || row.continuedFromId !== null) {
		throw new UserError('This exercise is part of the plan. Skip it instead of removing it.');
	}
	if (loggedSetCount(row.id) > 0) {
		throw new UserError('This exercise has logged sets. Remove them first.');
	}
	db.delete(workoutSessionExercises).where(eq(workoutSessionExercises.id, row.id)).run();
	return { id: row.id };
}

/**
 * Replaces an exercise. Before any set is logged it is swapped in place. After sets were
 * logged (full push-ups turned out too hard), those sets stay with the original and a new
 * entry right after it continues the remaining sets with the replacement.
 */
export async function substituteWorkoutExercise(
	input: typeof substituteWorkoutExerciseSchema._output
) {
	if (input.replacementId) {
		const existingReplacement = db
			.select({
				id: workoutSessionExercises.id,
				exerciseId: workoutSessionExercises.exerciseId
			})
			.from(workoutSessionExercises)
			.where(eq(workoutSessionExercises.id, input.replacementId))
			.get();
		if (existingReplacement) return existingReplacement;
	}
	const session = await requireTargetSession(input.sessionId, 'replacing exercises');
	const current = requireSessionExercise(session.id, input.sessionExerciseId);
	const replacement = requireActiveExercise(input.exerciseId);
	const continuation = db
		.select({ id: workoutSessionExercises.id })
		.from(workoutSessionExercises)
		.where(eq(workoutSessionExercises.continuedFromId, current.id))
		.get();
	if (continuation) {
		throw new UserError(
			'You already switched away from this exercise. Replace the new one instead.'
		);
	}

	if (loggedSetCount(current.id) === 0) {
		const originalExerciseId = current.substitutedForExerciseId ?? current.exerciseId;
		const restoringOriginal = replacement.id === originalExerciseId;
		db.update(workoutSessionExercises)
			.set({
				exerciseId: replacement.id,
				substitutedForExerciseId: restoringOriginal ? null : originalExerciseId,
				substitutionReason: restoringOriginal ? null : input.reason
			})
			.where(eq(workoutSessionExercises.id, current.id))
			.run();
		return { id: current.id, exerciseId: replacement.id };
	}

	if (replacement.id === current.exerciseId) {
		throw new UserError('That is the exercise you are already doing.');
	}
	const now = input.at ?? Date.now();
	const next = {
		id: input.replacementId ?? crypto.randomUUID(),
		sessionId: session.id,
		plannedExerciseId: current.plannedExerciseId,
		exerciseId: replacement.id,
		exerciseVariantId: null,
		position: current.position + 1,
		startedAt: now,
		endedAt: null,
		substitutedForExerciseId: current.exerciseId,
		substitutionReason: input.reason,
		painLevel: null,
		notes: current.notes,
		isSkipped: 0,
		skipReason: null,
		continuedFromId: current.id
	};
	db.transaction((tx) => {
		tx.update(workoutSessionExercises)
			.set({ position: sql`${workoutSessionExercises.position} + 1` })
			.where(
				and(
					eq(workoutSessionExercises.sessionId, session.id),
					gt(workoutSessionExercises.position, current.position)
				)
			)
			.run();
		tx.update(workoutSessionExercises)
			.set({ endedAt: now })
			.where(eq(workoutSessionExercises.id, current.id))
			.run();
		tx.insert(workoutSessionExercises).values(next).run();
	});
	return { id: next.id, exerciseId: replacement.id };
}

/**
 * Throws away the running workout, for one started by accident: the session, its exercises
 * and any logged sets are deleted, so it leaves no history and the plan rotation is unchanged.
 */
export async function cancelActiveWorkout(input?: { sessionId?: string }) {
	if (input?.sessionId) {
		db.delete(workoutSessions).where(eq(workoutSessions.id, input.sessionId)).run();
		return { id: input.sessionId };
	}
	const session = await getActiveWorkout();
	if (!session) throw new UserError('There is no workout in progress to cancel.');
	// Exercises and sets are removed with the session (ON DELETE CASCADE).
	db.delete(workoutSessions).where(eq(workoutSessions.id, session.id)).run();
	return { id: session.id };
}
