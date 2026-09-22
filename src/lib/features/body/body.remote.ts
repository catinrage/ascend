import { command, query } from '$app/server';
import {
	endBodyPhase,
	deleteProgressPhoto,
	getBodyPhases,
	getMeasurementHistory,
	listProgressPhotos,
	getWeightHistory,
	logBodyMeasurement,
	logBodyWeight,
	saveProgressPhoto,
	startBodyPhase
} from '$lib/server/body/service';
import {
	logBodyMeasurementSchema,
	logBodyWeightSchema,
	saveProgressPhotoSchema,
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
export const getProgressPhotosData = query(async () => listProgressPhotos());

export const logWeight = command(logBodyWeightSchema, async (input) => {
	return logBodyWeight(input);
});

export const logMeasurement = command(logBodyMeasurementSchema, async (input) =>
	logBodyMeasurement(input)
);
export const startPhase = command(startBodyPhaseSchema, async (input) => startBodyPhase(input));
export const finishPhase = command(uuidSchema, async (id) => endBodyPhase(id));
export const addProgressPhoto = command(saveProgressPhotoSchema, async (input) =>
	saveProgressPhoto(input)
);
export const removeProgressPhoto = command(uuidSchema, async (id) => deleteProgressPhoto(id));
