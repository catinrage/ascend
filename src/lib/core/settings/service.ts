import { eq } from 'drizzle-orm';
import { db } from '$lib/core/runtime';
import { appSettings } from '$lib/core/db/schema';
import type { updateWorkoutSettingsSchema } from '$lib/schemas/settings';

const APP_ID = 'app';

export async function ensureAppInitialized(): Promise<void> {
	const rows = await db.select().from(appSettings).where(eq(appSettings.id, APP_ID));
	if (rows.length > 0) return;
	const now = Date.now();
	await db.insert(appSettings).values({
		id: APP_ID,
		legacyPinHash: 'authentication-disabled',
		weightUnit: 'kg',
		measurementUnit: 'metric',
		timezone: 'UTC',
		theme: 'dark',
		autoLockMinutes: 15,
		autoStartRestTimer: 1,
		timerSound: 1,
		timerVibration: 1,
		wakeLockDuringWorkout: 1,
		defaultRestSeconds: 90,
		createdAt: now,
		updatedAt: now
	});
}

export async function getAppSettings() {
	const rows = await db.select().from(appSettings).where(eq(appSettings.id, APP_ID));
	if (rows.length === 0) {
		await ensureAppInitialized();
		const retry = await db.select().from(appSettings).where(eq(appSettings.id, APP_ID));
		return retry[0];
	}
	return rows[0];
}

export async function updateWorkoutSettings(input: typeof updateWorkoutSettingsSchema._output) {
	await ensureAppInitialized();
	const updatedAt = Date.now();
	const values = {
		autoStartRestTimer: input.autoStartRestTimer ? 1 : 0,
		timerSound: input.timerSound ? 1 : 0,
		timerVibration: input.timerVibration ? 1 : 0,
		wakeLockDuringWorkout: input.wakeLockDuringWorkout ? 1 : 0,
		defaultRestSeconds: input.defaultRestSeconds,
		updatedAt
	};
	await db.update(appSettings).set(values).where(eq(appSettings.id, APP_ID));
	return { id: APP_ID, ...values };
}
