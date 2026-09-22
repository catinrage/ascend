import { asc, eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { bars, equipment, exercises, plateInventory } from '$lib/server/db/schema';
import { newId, nowMs } from '$lib/schemas/common';
import type {
	createBarSchema,
	createEquipmentSchema,
	createExerciseSchema,
	savePlateInventorySchema
} from '$lib/schemas/library';

export async function listExercises() {
	return db.select().from(exercises).where(eq(exercises.active, 1)).orderBy(asc(exercises.name));
}

export async function createExercise(input: typeof createExerciseSchema._output) {
	const timestamp = nowMs();
	const exercise = {
		id: newId(),
		...input,
		notes: input.notes ?? null,
		active: 1,
		createdAt: timestamp,
		updatedAt: timestamp
	};
	await db.insert(exercises).values(exercise);
	return exercise;
}

export async function listEquipment() {
	return db.select().from(equipment).where(eq(equipment.active, 1)).orderBy(asc(equipment.name));
}

export async function createEquipment(input: typeof createEquipmentSchema._output) {
	const item = { id: newId(), ...input, notes: input.notes ?? null, active: 1 };
	await db.insert(equipment).values(item);
	return item;
}

export async function listBars() {
	return db.select().from(bars).where(eq(bars.active, 1)).orderBy(asc(bars.name));
}

export async function createBar(input: typeof createBarSchema._output) {
	const bar = {
		id: newId(),
		...input,
		equipmentId: input.equipmentId ?? null,
		notes: input.notes ?? null,
		active: 1
	};
	await db.insert(bars).values(bar);
	return bar;
}

export async function listPlateInventory() {
	return db
		.select()
		.from(plateInventory)
		.where(eq(plateInventory.active, 1))
		.orderBy(asc(plateInventory.weightG));
}

export async function savePlateInventory(input: typeof savePlateInventorySchema._output) {
	const existing = (
		await db
			.select({ id: plateInventory.id })
			.from(plateInventory)
			.where(eq(plateInventory.weightG, input.weightG))
			.limit(1)
	)[0];
	if (existing) {
		await db
			.update(plateInventory)
			.set({ availableCount: input.availableCount, active: 1 })
			.where(eq(plateInventory.id, existing.id));
		return { id: existing.id, ...input, active: 1 };
	}
	const plate = { id: newId(), ...input, active: 1 };
	await db.insert(plateInventory).values(plate);
	return plate;
}
