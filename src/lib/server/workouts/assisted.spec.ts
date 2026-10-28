import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Fixed id from ascend-additions.ts.
const ASSISTED_DIP = '0db8e76f-b5ac-4ee0-917c-ce2d42371d60';

const directory = mkdtempSync(join(tmpdir(), 'ascend-assisted-'));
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
	rir: null,
	rpeX10: null,
	notes: null,
	barId: null,
	platesPerSideG: null,
	sides: null,
	bouts: null
};
const finishDetails = {
	energyAfter: null,
	difficulty: null,
	painLevel: null,
	bodyWeightG: null,
	satisfaction: null,
	reflection: null,
	notes: null
};

describe('assisted exercises', () => {
	it('counts less assistance as the record and adds no volume', async () => {
		await workouts.startHomeWorkout();
		const dip = await flow.addWorkoutExercise({ exerciseId: ASSISTED_DIP });
		for (const [displayWeightG, reps] of [
			[30_000, 10],
			[20_000, 6],
			[20_000, 8],
			[25_000, 12]
		]) {
			await workouts.logWorkoutSet({
				id: crypto.randomUUID(),
				sessionExerciseId: dip.id,
				...setInput,
				displayWeightG,
				reps
			});
		}
		const { id } = await workouts.finishActiveWorkout(finishDetails);

		const record = (await workouts.getPersonalRecords()).find(
			(item) => item.exerciseId === ASSISTED_DIP
		);
		expect(record).toMatchObject({
			assisted: true,
			leastAssistanceG: 20_000,
			repsAtLeastAssistance: 8,
			estimated1rmG: 0
		});
		expect((await workouts.getWorkoutSessionDetail(id))!.volumeG).toBe(0);
		expect((await workouts.getWorkoutHistory())[0].volumeG).toBe(0);
		const progress = (await workouts.getExerciseProgress(ASSISTED_DIP))!;
		expect(progress.sessions[0].sets.every((set) => set.estimated1rmG === null)).toBe(true);
	});

	it('re-reads logged sets when an exercise stops being assisted', async () => {
		await library.setExerciseLoadType({ id: ASSISTED_DIP, loadType: 'machine_stack' });
		expect((await workouts.getWorkoutHistory())[0].volumeG).toBe(
			30_000 * 10 + 20_000 * 6 + 20_000 * 8 + 25_000 * 12
		);
		await library.setExerciseLoadType({ id: ASSISTED_DIP, loadType: 'bodyweight_assisted' });
		expect((await workouts.getWorkoutHistory())[0].volumeG).toBe(0);
	});
});
