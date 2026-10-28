import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const directory = mkdtempSync(join(tmpdir(), 'ascend-sides-'));
let workouts: typeof import('./service');
let flow: typeof import('./flow');
let library: typeof import('$lib/server/library/service');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	workouts = await import('./service');
	flow = await import('./flow');
	library = await import('$lib/server/library/service');
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

const setInput = {
	type: 'working' as const,
	durationSeconds: null,
	bouts: null,
	rir: null,
	rpeX10: null,
	notes: null,
	barId: null,
	platesPerSideG: null
};
const finishDetails = {
	energyAfter: null,
	difficulty: null,
	painLevel: null,
	bodyWeightG: null,
	satisfaction: null,
	reflection: null
};
const curlSet = (rightG: number, rightReps: number, leftG: number, leftReps: number) => ({
	...setInput,
	// The client sends the stronger side as the totals; the server works them out again.
	displayWeightG: 0,
	reps: 1,
	sides: {
		right: { weightG: rightG, reps: rightReps, durationSeconds: null },
		left: { weightG: leftG, reps: leftReps, durationSeconds: null }
	}
});

describe('sets done one side at a time', () => {
	it('keeps each side and stands in with the stronger one', async () => {
		const curl = await library.createExercise({
			name: 'Test Concentration Curl',
			loadType: 'dumbbell_per_hand',
			measure: 'reps',
			defaultRestSeconds: 60
		});
		await library.setExerciseUnilateral({ id: curl.id, unilateral: true });

		await workouts.startHomeWorkout();
		const entry = await flow.addWorkoutExercise({ exerciseId: curl.id });
		await workouts.logWorkoutSet({
			id: crypto.randomUUID(),
			sessionExerciseId: entry.id,
			...curlSet(10_000, 10, 5_000, 12)
		});

		const active = (await workouts.getActiveWorkoutDetail())!;
		const [exercise] = active.exercises;
		expect(exercise.unilateral).toBe(true);
		expect(exercise.sets[0]).toMatchObject({
			displayWeightG: 10_000,
			reps: 10,
			sides: {
				right: { weightG: 10_000, reps: 10, durationSeconds: null },
				left: { weightG: 5_000, reps: 12, durationSeconds: null }
			}
		});

		const { id } = await workouts.finishActiveWorkout(finishDetails);
		const detail = (await workouts.getWorkoutSessionDetail(id))!;
		expect(detail.volumeG).toBe(10_000 * 10 + 5_000 * 12);
		expect((await workouts.getWorkoutHistory())[0].volumeG).toBe(10_000 * 10 + 5_000 * 12);

		const record = (await workouts.getPersonalRecords()).find(
			(item) => item.exerciseId === curl.id
		);
		expect(record?.maxWeightG).toBe(10_000);
		expect(record?.sides?.left).toBeGreaterThan(0);
		expect(record?.sides?.right).toBeGreaterThan(record!.sides!.left);
	});

	it('marks a better left side as a record in the next workout', async () => {
		const curl = (await library.listExerciseSummaries()).find(
			(item) => item.name === 'Test Concentration Curl'
		)!;
		await workouts.startHomeWorkout();
		const entry = await flow.addWorkoutExercise({ exerciseId: curl.id });
		const active = (await workouts.getActiveWorkoutDetail())!;
		expect(active.exercises[0].bests.left.maxWeightG).toBe(5_000);

		await workouts.logWorkoutSet({
			id: crypto.randomUUID(),
			sessionExerciseId: entry.id,
			...curlSet(10_000, 10, 6_000, 10)
		});
		const { id } = await workouts.finishActiveWorkout(finishDetails);
		const detail = (await workouts.getWorkoutSessionDetail(id))!;
		expect(detail.exercises[0].sets[0].records.map((record) => record.label)).toEqual([
			'Left · Heaviest yet'
		]);
	});
});
