import { desc, eq, isNull } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { bodyMeasurements, bodyPhases, bodyWeightEntries } from '$lib/server/db/schema';
import type { LogBodyMeasurementInput, StartBodyPhaseInput } from '$lib/schemas/body';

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

export async function getBodyPhases() {
	return db.select().from(bodyPhases).orderBy(desc(bodyPhases.startsAt));
}

export async function startBodyPhase(input: StartBodyPhaseInput) {
	const timestamp = Date.now();
	const latestWeight = (
		await db.select().from(bodyWeightEntries).orderBy(desc(bodyWeightEntries.measuredAt)).limit(1)
	)[0];
	const phase = {
		id: crypto.randomUUID(),
		phase: input.phase,
		startsAt: timestamp,
		endsAt: null,
		startWeightG: latestWeight?.weightG ?? null,
		targetWeightG: input.targetWeightG,
		notes: input.notes
	};
	await db.transaction(async (tx) => {
		await tx.update(bodyPhases).set({ endsAt: timestamp }).where(isNull(bodyPhases.endsAt));
		await tx.insert(bodyPhases).values(phase);
	});
	return phase;
}

export async function endBodyPhase(id: string) {
	const phase = (
		await db.select({ id: bodyPhases.id }).from(bodyPhases).where(eq(bodyPhases.id, id)).limit(1)
	)[0];
	if (!phase) throw new Error('Body phase not found.');
	await db.update(bodyPhases).set({ endsAt: Date.now() }).where(eq(bodyPhases.id, id));
	return { id };
}
