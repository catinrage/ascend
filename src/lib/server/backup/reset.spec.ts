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

describe('timed exercises from older data', () => {
	const PLANK = '96aab32c-f313-5674-9af4-7384a124100f';
	const measureOf = async (id: string) => {
		const { db } = await import('$lib/server/db');
		const { exercises } = await import('$lib/server/db/schema');
		const { eq } = await import('drizzle-orm');
		return db
			.select({ measure: exercises.measure })
			.from(exercises)
			.where(eq(exercises.id, id))
			.get()?.measure;
	};

	it('installs the library with holds and cardio already timed', async () => {
		expect(await measureOf(PLANK)).toBe('duration');
	});

	it('marks timed exercises when restoring a backup made before they existed', async () => {
		const current = await backup.exportBackup();
		const old = {
			...current,
			version: 4,
			data: {
				...current.data,
				exercises: current.data.exercises.map((row) => {
					// eslint-disable-next-line @typescript-eslint/no-unused-vars
					const { measure, ...rest } = row;
					return rest;
				})
			}
		};

		await backup.importBackup(old);

		expect(await measureOf(PLANK)).toBe('duration');
	});
});
