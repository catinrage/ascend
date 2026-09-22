import { command, query } from '$app/server';
import { getRequestEvent } from '$app/server';
import { requireUnlocked } from '$lib/server/auth/guard';
import { getWeightHistory, logBodyWeight } from '$lib/server/body/service';
import { logBodyWeightSchema } from '$lib/schemas/body';
import { getBodyOverview } from '$lib/server/workouts/service';

export const getBodyOverviewData = query(async () => {
	const { cookies } = getRequestEvent();
	await requireUnlocked(cookies);
	return getBodyOverview();
});

export const getWeightHistoryData = query(async () => {
	const { cookies } = getRequestEvent();
	await requireUnlocked(cookies);
	return getWeightHistory();
});

export const logWeight = command(logBodyWeightSchema, async (input) => {
	const { cookies } = getRequestEvent();
	await requireUnlocked(cookies);
	return logBodyWeight(input);
});
