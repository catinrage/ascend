import { z } from 'zod';
import {
	getExerciseLibraryStatus,
	installExerciseLibrary
} from '$lib/core/library/catalog/install';
import * as library from '$lib/core/library/service';
import { uuidSchema } from '$lib/schemas/common';
import {
	assignExerciseMuscleSchema,
	createBarSchema,
	createEquipmentSchema,
	createExerciseSchema,
	createMuscleSchema,
	savePlateInventorySchema,
	setExerciseLoadTypeSchema,
	setExerciseMeasureSchema,
	setExerciseUnilateralSchema
} from '$lib/schemas/library';
import { command, query } from '../rpc.svelte';

export const getExercises = query(async () => library.listExercises());
export const getExerciseSummaries = query(async () => library.listExerciseSummaries());
export const getExerciseDetailData = query(uuidSchema, async (id) => library.getExerciseDetail(id));
export const addExercise = command(createExerciseSchema, async (input) =>
	library.createExercise(input)
);
export const saveExerciseMeasure = command(setExerciseMeasureSchema, async (input) =>
	library.setExerciseMeasure(input)
);
export const saveExerciseUnilateral = command(setExerciseUnilateralSchema, async (input) =>
	library.setExerciseUnilateral(input)
);
export const saveExerciseLoadType = command(setExerciseLoadTypeSchema, async (input) =>
	library.setExerciseLoadType(input)
);
export const getEquipment = query(async () => library.listEquipment());
export const addEquipment = command(createEquipmentSchema, async (input) =>
	library.createEquipment(input)
);
export const getBars = query(async () => library.listBars());
export const addBar = command(createBarSchema, async (input) => library.createBar(input));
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
