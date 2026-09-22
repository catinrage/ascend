import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { appSettings } from '$lib/server/db/schema';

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
