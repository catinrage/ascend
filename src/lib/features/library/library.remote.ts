import { command, query } from '$app/server';
import { createBarSchema, createEquipmentSchema, createExerciseSchema } from '$lib/schemas/library';
import * as library from '$lib/server/library/service';

export const getExercises = query(async () => {
	return library.listExercises();
});
export const addExercise = command(createExerciseSchema, async (input) => {
	return library.createExercise(input);
});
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
