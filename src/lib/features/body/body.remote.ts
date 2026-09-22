import { command, query } from '$app/server';
import {
	getMeasurementHistory,
	getWeightHistory,
	logBodyMeasurement,
	logBodyWeight
} from '$lib/server/body/service';
import { logBodyMeasurementSchema, logBodyWeightSchema } from '$lib/schemas/body';
import { getBodyOverview } from '$lib/server/workouts/service';

export const getBodyOverviewData = query(async () => {
	return getBodyOverview();
});

export const getWeightHistoryData = query(async () => {
	return getWeightHistory();
});

export const getMeasurementHistoryData = query(async () => getMeasurementHistory());

export const logWeight = command(logBodyWeightSchema, async (input) => {
	return logBodyWeight(input);
});

export const logMeasurement = command(logBodyMeasurementSchema, async (input) =>
	logBodyMeasurement(input)
);
