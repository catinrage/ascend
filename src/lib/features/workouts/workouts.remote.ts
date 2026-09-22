import { command, query } from '$app/server';
import { getRequestEvent } from '$app/server';
import { requireUnlocked } from '$lib/server/auth/guard';
import { getActiveWorkout, getLastCompletedSession, getToday, resolveToday } from '$lib/server/workouts/service';

export const getTodayData = query(async () => {
	const { cookies } = getRequestEvent();
	await requireUnlocked(cookies);
	return getToday();
});

export const getActiveWorkoutData = query(async () => {
	const { cookies } = getRequestEvent();
	await requireUnlocked(cookies);
	return getActiveWorkout();
});

export const getLastSession = query(async () => {
	const { cookies } = getRequestEvent();
	await requireUnlocked(cookies);
	return getLastCompletedSession();
});
