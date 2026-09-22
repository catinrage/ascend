import { command, query } from '$app/server';
import { z } from 'zod';
import {
	finishActiveWorkout,
	getActiveWorkout,
	getActiveWorkoutDetail,
	getLastCompletedSession,
	getPersonalRecords,
	getWorkoutHistory,
	getWorkoutSessionDetail,
	getToday,
	logWorkoutSet,
	setWorkoutExerciseSkipped,
	startWorkout,
	updateActiveWorkoutSession
} from '$lib/server/workouts/service';
import {
	logWorkoutSetSchema,
	setWorkoutExerciseSkippedSchema,
	updateWorkoutSessionSchema
} from '$lib/schemas/training';
import { uuidSchema } from '$lib/schemas/common';

export const getTodayData = query(async () => {
	return getToday();
});

export const getActiveWorkoutData = query(async () => {
	return getActiveWorkout();
});

export const getLastSession = query(async () => {
	return getLastCompletedSession();
});

export const getWorkoutHistoryData = query(async () => getWorkoutHistory());
export const getPersonalRecordsData = query(async () => getPersonalRecords());
export const getWorkoutSessionDetailData = query(uuidSchema, async (sessionId) =>
	getWorkoutSessionDetail(sessionId)
);

export const getActiveWorkoutDetailData = query(async () => getActiveWorkoutDetail());
export const startActiveWorkout = command(z.object({}), async () => startWorkout());
export const finishWorkout = command(z.object({}), async () => finishActiveWorkout());
export const logSet = command(logWorkoutSetSchema, async (input) => logWorkoutSet(input));
export const toggleExerciseSkipped = command(setWorkoutExerciseSkippedSchema, async (input) =>
	setWorkoutExerciseSkipped(input)
);
export const saveWorkoutSessionDetails = command(updateWorkoutSessionSchema, async (input) =>
	updateActiveWorkoutSession(input)
);
