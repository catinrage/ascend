import { desc } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { bodyWeightEntries } from '$lib/server/db/schema';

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
