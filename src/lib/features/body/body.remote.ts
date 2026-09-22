import { command, query } from '$app/server';
import {
	endBodyPhase,
	getBodyPhases,
	getMeasurementHistory,
	getWeightHistory,
	logBodyMeasurement,
	logBodyWeight,
	startBodyPhase
} from '$lib/server/body/service';
import {
	logBodyMeasurementSchema,
	logBodyWeightSchema,
	startBodyPhaseSchema
} from '$lib/schemas/body';
import { uuidSchema } from '$lib/schemas/common';
import { getBodyOverview } from '$lib/server/workouts/service';

export const getBodyOverviewData = query(async () => {
	return getBodyOverview();
});

export const getWeightHistoryData = query(async () => {
	return getWeightHistory();
});

export const getMeasurementHistoryData = query(async () => getMeasurementHistory());
export const getBodyPhasesData = query(async () => getBodyPhases());

export const logWeight = command(logBodyWeightSchema, async (input) => {
	return logBodyWeight(input);
});

export const logMeasurement = command(logBodyMeasurementSchema, async (input) =>
	logBodyMeasurement(input)
);
export const startPhase = command(startBodyPhaseSchema, async (input) => startBodyPhase(input));
export const finishPhase = command(uuidSchema, async (id) => endBodyPhase(id));
