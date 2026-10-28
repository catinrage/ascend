import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Library ids are stable (see scripts/build-exercise-library.mjs and ascend-additions.ts).
const PUSHUPS = '47fc3e35-c8db-53b3-8d6b-c6f04e6a7876';

const directory = mkdtempSync(join(tmpdir(), 'ascend-achievements-'));
let workouts: typeof import('$lib/server/workouts/service');
let flow: typeof import('$lib/server/workouts/flow');
let service: typeof import('./service');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	workouts = await import('$lib/server/workouts/service');
	flow = await import('$lib/server/workouts/flow');
	service = await import('./service');
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe('achievements service', () => {
	it('starts with nothing unlocked', async () => {
		const result = await service.getAchievements('UTC');
		expect(result.badges.every((badge) => badge.unlockedAt === null)).toBe(true);
		expect(result.level).toMatchObject({ level: 1, xp: 0 });
		expect(result.streak.weeklyTarget).toBe(3);
	});

	it('rewards a finished workout from its logged sets', async () => {
		await workouts.startHomeWorkout();
		const pushups = await flow.addWorkoutExercise({ exerciseId: PUSHUPS });
		for (const reps of [12, 10]) {
			await workouts.logWorkoutSet({
				id: crypto.randomUUID(),
				sessionExerciseId: pushups.id,
				displayWeightG: 0,
				type: 'working',
				reps,
				durationSeconds: null,
				rir: null,
				rpeX10: null,
				notes: null,
				barId: null,
				platesPerSideG: null,
				sides: null,
				bouts: null
			});
		}
		const { id } = await workouts.finishActiveWorkout({
			energyAfter: null,
			difficulty: null,
			painLevel: null,
			bodyWeightG: null,
			satisfaction: null,
			reflection: null
		});

		const rewards = await service.getSessionRewards(id, 'Asia/Tehran');
		expect(rewards?.badges.map((badge) => badge.id)).toEqual(['workouts-1', 'home-1']);
		// Two sets, the workout and two badges.
		expect(rewards).toMatchObject({ xp: 2 * 10 + 50 + 2 * 100, records: 0, levelUp: 2 });
		expect((await service.getAchievements('UTC')).streak.thisWeek).toBe(1);
	});
});
