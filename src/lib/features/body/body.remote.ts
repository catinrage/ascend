import { command, query } from '$app/server';
import { getWeightHistory, logBodyWeight } from '$lib/server/body/service';
import { logBodyWeightSchema } from '$lib/schemas/body';
import { getBodyOverview } from '$lib/server/workouts/service';

export const getBodyOverviewData = query(async () => {
	return getBodyOverview();
});

export const getWeightHistoryData = query(async () => {
	return getWeightHistory();
});

export const logWeight = command(logBodyWeightSchema, async (input) => {
	return logBodyWeight(input);
});
