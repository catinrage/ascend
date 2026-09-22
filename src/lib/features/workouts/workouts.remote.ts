import { command, query } from '$app/server';
import { z } from 'zod';
import {
	finishActiveWorkout,
	getActiveWorkout,
	getActiveWorkoutDetail,
	getLastCompletedSession,
	getWorkoutHistory,
	getToday,
	logWorkoutSet,
	startWorkout
} from '$lib/server/workouts/service';
import { logWorkoutSetSchema } from '$lib/schemas/training';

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

export const getActiveWorkoutDetailData = query(async () => getActiveWorkoutDetail());
export const startActiveWorkout = command(z.object({}), async () => startWorkout());
export const finishWorkout = command(z.object({}), async () => finishActiveWorkout());
export const logSet = command(logWorkoutSetSchema, async (input) => logWorkoutSet(input));
