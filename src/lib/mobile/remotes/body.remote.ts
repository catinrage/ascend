import {
	deleteProgressPhoto,
	endBodyPhase,
	getBodyPhases,
	getMeasurementHistory,
	getWeightHistory,
	listProgressPhotos,
	logBodyMeasurement,
	logBodyWeight,
	saveProgressPhoto,
	startBodyPhase
} from '$lib/core/body/service';
import { getBodyOverview } from '$lib/core/workouts/service';
import {
	logBodyMeasurementSchema,
	logBodyWeightSchema,
	saveProgressPhotoSchema,
	startBodyPhaseSchema
} from '$lib/schemas/body';
import { uuidSchema } from '$lib/schemas/common';
import { command, query } from '../rpc.svelte';

export const getBodyOverviewData = query(async () => getBodyOverview());
export const getWeightHistoryData = query(async () => getWeightHistory());
export const getMeasurementHistoryData = query(async () => getMeasurementHistory());
export const getBodyPhasesData = query(async () => getBodyPhases());
export const getProgressPhotosData = query(async () => listProgressPhotos());

export const logWeight = command(logBodyWeightSchema, async (input) => logBodyWeight(input));
export const logMeasurement = command(logBodyMeasurementSchema, async (input) =>
	logBodyMeasurement(input)
);
export const startPhase = command(startBodyPhaseSchema, async (input) => startBodyPhase(input));
export const finishPhase = command(uuidSchema, async (id) => endBodyPhase(id));
export const addProgressPhoto = command(saveProgressPhotoSchema, async (input) =>
	saveProgressPhoto(input)
);
export const removeProgressPhoto = command(uuidSchema, async (id) => deleteProgressPhoto(id));
