import { query } from '$app/server';
import { getActiveWorkout, getLastCompletedSession, getToday } from '$lib/server/workouts/service';

export const getTodayData = query(async () => {
	return getToday();
});

export const getActiveWorkoutData = query(async () => {
	return getActiveWorkout();
});

export const getLastSession = query(async () => {
	return getLastCompletedSession();
});
