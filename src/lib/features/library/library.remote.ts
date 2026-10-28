import { command, query } from '$app/server';
import { z } from 'zod';
import { uuidSchema } from '$lib/schemas/common';
import {
	createBarSchema,
	createEquipmentSchema,
	createExerciseSchema,
	createMuscleSchema,
	assignExerciseMuscleSchema,
	savePlateInventorySchema,
	setExerciseLoadTypeSchema,
	setExerciseMeasureSchema,
	setExerciseUnilateralSchema
} from '$lib/schemas/library';
import * as library from '$lib/server/library/service';
import {
	getExerciseLibraryStatus,
	installExerciseLibrary
} from '$lib/server/library/catalog/install';

export const getExercises = query(async () => {
	return library.listExercises();
});
export const getExerciseSummaries = query(async () => library.listExerciseSummaries());
export const getExerciseDetailData = query(uuidSchema, async (id) => library.getExerciseDetail(id));
export const addExercise = command(createExerciseSchema, async (input) => {
	return library.createExercise(input);
});
export const saveExerciseMeasure = command(setExerciseMeasureSchema, async (input) =>
	library.setExerciseMeasure(input)
);
export const saveExerciseUnilateral = command(setExerciseUnilateralSchema, async (input) =>
	library.setExerciseUnilateral(input)
);
export const saveExerciseLoadType = command(setExerciseLoadTypeSchema, async (input) =>
	library.setExerciseLoadType(input)
);
export const getEquipment = query(async () => {
	return library.listEquipment();
});
export const addEquipment = command(createEquipmentSchema, async (input) => {
	return library.createEquipment(input);
});
export const getBars = query(async () => {
	return library.listBars();
});
export const addBar = command(createBarSchema, async (input) => {
	return library.createBar(input);
});
export const getPlateInventory = query(async () => library.listPlateInventory());
export const savePlate = command(savePlateInventorySchema, async (input) =>
	library.savePlateInventory(input)
);
export const getMuscles = query(async () => library.listMuscles());
export const getExerciseMuscles = query(async () => library.listExerciseMuscles());
export const addMuscle = command(createMuscleSchema, async (input) => library.createMuscle(input));
export const setExerciseMuscle = command(assignExerciseMuscleSchema, async (input) =>
	library.assignExerciseMuscle(input)
);
export const getLibraryStatus = query(async () => getExerciseLibraryStatus());
export const addMissingLibraryExercises = command(z.object({}), async () =>
	installExerciseLibrary()
);
