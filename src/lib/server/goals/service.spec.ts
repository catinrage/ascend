import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Library ids are stable (see scripts/build-exercise-library.mjs and ascend-additions.ts).
const DEAD_HANG = '58efc294-ef24-4c1c-80db-43110272b678';
const PUSHUPS = '47fc3e35-c8db-53b3-8d6b-c6f04e6a7876';

const directory = mkdtempSync(join(tmpdir(), 'ascend-goals-'));
let goals: typeof import('./service');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	goals = await import('./service');
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe('rep or time goals', () => {
	it('are a time in seconds for timed exercises and reps otherwise', async () => {
		const hang = await goals.createGoal({
			type: 'reps',
			name: '90 s dead hang',
			exerciseId: DEAD_HANG,
			targetValue: 90,
			unit: 'reps'
		});
		const pushups = await goals.createGoal({
			type: 'reps',
			name: '30 push-ups',
			exerciseId: PUSHUPS,
			targetValue: 30,
			unit: 's'
		});

		expect(hang).toMatchObject({ targetValue: 90, unit: 's' });
		expect(pushups).toMatchObject({ targetValue: 30, unit: 'reps' });
	});
});
