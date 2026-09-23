import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const directory = mkdtempSync(join(tmpdir(), 'ascend-reset-'));
let backup: typeof import('./service');
let plans: typeof import('$lib/server/training/plans');
let body: typeof import('$lib/server/body/service');
let settings: typeof import('$lib/server/settings/service');
let library: typeof import('$lib/server/library/catalog/install');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	backup = await import('./service');
	plans = await import('$lib/server/training/plans');
	body = await import('$lib/server/body/service');
	settings = await import('$lib/server/settings/service');
	library = await import('$lib/server/library/catalog/install');
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe('resetAllData', () => {
	it('returns the database to a fresh install', async () => {
		await plans.createPlan({ name: 'Month 1', dayCount: 4, activate: true, coachNotes: null });
		await body.logBodyWeight({ weightG: 82_400 });
		await settings.updateWorkoutSettings({
			autoStartRestTimer: false,
			timerSound: false,
			timerVibration: false,
			wakeLockDuringWorkout: false,
			defaultRestSeconds: 300
		});

		await backup.resetAllData();

		const info = await backup.getDatabaseInfo();
		expect(info.tables.training_plans).toBe(0);
		expect(info.tables.body_weight_entries).toBe(0);
		expect(info.tables.exercises).toBe(library.EXERCISE_LIBRARY_SIZE);
		const fresh = await settings.getAppSettings();
		expect(fresh).toMatchObject({ defaultRestSeconds: 90, timerSound: 1, autoStartRestTimer: 1 });
	});
});
