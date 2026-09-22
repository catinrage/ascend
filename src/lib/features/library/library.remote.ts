import { command, query } from '$app/server';
import { getRequestEvent } from '$app/server';
import { requireUnlocked } from '$lib/server/auth/guard';
import { createBarSchema, createEquipmentSchema, createExerciseSchema } from '$lib/schemas/library';
import * as library from '$lib/server/library/service';

async function ensureUnlocked() {
	await requireUnlocked(getRequestEvent().cookies);
}

export const getExercises = query(async () => {
	await ensureUnlocked();
	return library.listExercises();
});
export const addExercise = command(createExerciseSchema, async (input) => {
	await ensureUnlocked();
	return library.createExercise(input);
});
export const getEquipment = query(async () => {
	await ensureUnlocked();
	return library.listEquipment();
});
export const addEquipment = command(createEquipmentSchema, async (input) => {
	await ensureUnlocked();
	return library.createEquipment(input);
});
export const getBars = query(async () => {
	await ensureUnlocked();
	return library.listBars();
});
export const addBar = command(createBarSchema, async (input) => {
	await ensureUnlocked();
	return library.createBar(input);
});
