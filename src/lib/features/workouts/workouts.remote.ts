import { command, query } from '$app/server';
import { z } from 'zod';
import {
	finishActiveWorkout,
	deleteLatestWorkoutSet,
	getActiveWorkout,
	getActiveWorkoutDetail,
	getExerciseProgress,
	getLastCompletedSession,
	getMuscleSetStats,
	getPersonalRecords,
	getWorkoutHistory,
	getWorkoutSessionDetail,
	getToday,
	logWorkoutSet,
	setWorkoutExerciseSkipped,
	startWorkout,
	substituteWorkoutExercise,
	updateWorkoutSet,
	updateActiveWorkoutSession
} from '$lib/server/workouts/service';
import {
	logWorkoutSetSchema,
	deleteWorkoutSetSchema,
	finishWorkoutSchema,
	setWorkoutExerciseSkippedSchema,
	substituteWorkoutExerciseSchema,
	updateWorkoutSetSchema,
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
export const getMuscleSetStatsData = query(async () => getMuscleSetStats());
export const getExerciseProgressData = query(uuidSchema, async (exerciseId) =>
	getExerciseProgress(exerciseId)
);
export const getWorkoutSessionDetailData = query(uuidSchema, async (sessionId) =>
	getWorkoutSessionDetail(sessionId)
);

export const getActiveWorkoutDetailData = query(async () => getActiveWorkoutDetail());
export const startActiveWorkout = command(
	z.object({ planDayId: z.uuid().optional() }),
	async ({ planDayId }) => startWorkout(planDayId)
);
export const finishWorkout = command(finishWorkoutSchema, async (input) =>
	finishActiveWorkout(input)
);
export const logSet = command(logWorkoutSetSchema, async (input) => logWorkoutSet(input));
export const editWorkoutSet = command(updateWorkoutSetSchema, async (input) =>
	updateWorkoutSet(input)
);
export const removeLatestWorkoutSet = command(deleteWorkoutSetSchema, async ({ id }) =>
	deleteLatestWorkoutSet(id)
);
export const toggleExerciseSkipped = command(setWorkoutExerciseSkippedSchema, async (input) =>
	setWorkoutExerciseSkipped(input)
);
export const replaceWorkoutExercise = command(substituteWorkoutExerciseSchema, async (input) =>
	substituteWorkoutExercise(input)
);
export const saveWorkoutSessionDetails = command(updateWorkoutSessionSchema, async (input) =>
	updateActiveWorkoutSession(input)
);
