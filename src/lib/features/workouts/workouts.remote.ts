import { command, query } from '$app/server';
import {
	finishActiveWorkout,
	deleteLatestWorkoutSet,
	getActiveWorkout,
	getActiveWorkoutDetail,
	getExerciseProgress,
	getLastCompletedSession,
	getMuscleSetStats,
	getTrainingInsights,
	getPersonalRecords,
	getPracticedExercises,
	getWorkoutHistory,
	getWorkoutSessionDetail,
	getWorkoutStarterPack,
	getToday,
	logWorkoutSet,
	setWorkoutExerciseSkipped,
	startHomeWorkout,
	startWorkout,
	updateWorkoutSet,
	updateActiveWorkoutSession
} from '$lib/server/workouts/service';
import {
	addWorkoutExercise,
	cancelActiveWorkout,
	removeWorkoutExercise,
	substituteWorkoutExercise,
	updateWarmup
} from '$lib/server/workouts/flow';
import {
	cancelWorkoutSchema,
	logWorkoutSetSchema,
	deleteWorkoutSetSchema,
	finishWorkoutSchema,
	setWorkoutExerciseSkippedSchema,
	startHomeWorkoutSchema,
	startWorkoutSchema,
	substituteWorkoutExerciseSchema,
	addWorkoutExerciseSchema,
	removeWorkoutExerciseSchema,
	warmupActionSchema,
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
export const getPracticedExercisesData = query(async () => getPracticedExercises());
export const getMuscleSetStatsData = query(async () => getMuscleSetStats());
export const getTrainingInsightsData = query(async () => getTrainingInsights());
export const getExerciseProgressData = query(uuidSchema, async (exerciseId) =>
	getExerciseProgress(exerciseId)
);
export const getWorkoutSessionDetailData = query(uuidSchema, async (sessionId) =>
	getWorkoutSessionDetail(sessionId)
);

export const getActiveWorkoutDetailData = query(async () => getActiveWorkoutDetail());
export const getWorkoutStarterPackData = query(async () => getWorkoutStarterPack());
export const startActiveWorkout = command(startWorkoutSchema, async (input) => startWorkout(input));
export const startHomeWorkoutSession = command(startHomeWorkoutSchema, async (input) =>
	startHomeWorkout(input)
);
export const finishWorkout = command(finishWorkoutSchema, async (input) =>
	finishActiveWorkout(input)
);
export const logSet = command(logWorkoutSetSchema, async (input) => logWorkoutSet(input));
export const editWorkoutSet = command(updateWorkoutSetSchema, async (input) =>
	updateWorkoutSet(input)
);
export const removeLatestWorkoutSet = command(deleteWorkoutSetSchema, async (input) =>
	deleteLatestWorkoutSet(input.id, {
		sessionId: input.sessionId,
		allowMissing: input.allowMissing
	})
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

export const setWarmup = command(warmupActionSchema, async (input) => updateWarmup(input));
export const addExerciseToWorkout = command(addWorkoutExerciseSchema, async (input) =>
	addWorkoutExercise(input)
);
export const removeExerciseFromWorkout = command(removeWorkoutExerciseSchema, async (input) =>
	removeWorkoutExercise(input)
);
export const cancelWorkout = command(cancelWorkoutSchema, async (input) =>
	cancelActiveWorkout(input)
);
