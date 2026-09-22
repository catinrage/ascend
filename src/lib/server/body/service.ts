import { desc } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { bodyMeasurements, bodyWeightEntries } from '$lib/server/db/schema';
import type { LogBodyMeasurementInput } from '$lib/schemas/body';

export async function logBodyWeight(input: {
	weightG: number;
	measuredAt?: number;
	condition?: string;
	notes?: string;
}) {
	const now = Date.now();
	const row = {
		id: crypto.randomUUID(),
		measuredAt: input.measuredAt ?? now,
		weightG: input.weightG,
		condition: input.condition ?? null,
		notes: input.notes ?? null
	};
	await db.insert(bodyWeightEntries).values(row);
	return row;
}

export async function getWeightHistory(limit = 100) {
	return db
		.select()
		.from(bodyWeightEntries)
		.orderBy(desc(bodyWeightEntries.measuredAt))
		.limit(limit);
}

export async function logBodyMeasurement(input: LogBodyMeasurementInput) {
	const row = {
		id: crypto.randomUUID(),
		measuredAt: input.measuredAt ?? Date.now(),
		type: input.type,
		customName: input.type === 'custom' ? input.customName : null,
		valueMm: input.valueMm,
		notes: input.notes
	};
	await db.insert(bodyMeasurements).values(row);
	return row;
}

export async function getMeasurementHistory(limit = 100) {
	return db.select().from(bodyMeasurements).orderBy(desc(bodyMeasurements.measuredAt)).limit(limit);
}
