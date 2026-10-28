import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Library ids are stable (see scripts/build-exercise-library.mjs).
const BENCH_PRESS = '43c1b8eb-5e52-53ab-85fe-a67004330d45';
const PLANK = '96aab32c-f313-5674-9af4-7384a124100f';

const directory = mkdtempSync(join(tmpdir(), 'ascend-workouts-'));
let plans: typeof import('$lib/server/training/plans');
let workouts: typeof import('./service');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	plans = await import('$lib/server/training/plans');
	workouts = await import('./service');
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

const base = { setCount: 3, restSeconds: 60, targetRir: null, notes: null };

async function startCoreWorkout() {
	const plan = await plans.createPlan({
		name: 'Core',
		dayCount: 1,
		activate: true,
		coachNotes: null
	});
	const day = (await plans.getPlanEditor(plan.id))!.days[0];
	await plans.addPlanExercise({
		planDayId: day.id,
		exerciseId: PLANK,
		...base,
		minReps: null,
		maxReps: null,
		durationSeconds: 45
	});
	await plans.addPlanExercise({
		planDayId: day.id,
		exerciseId: BENCH_PRESS,
		...base,
		minReps: 8,
		maxReps: 10,
		durationSeconds: null
	});
	await workouts.startWorkout();
	return (await workouts.getActiveWorkoutDetail())!;
}

const setInput = {
	displayWeightG: 0,
	type: 'working' as const,
	rir: null,
	rpeX10: null,
	notes: null,
	barId: null,
	platesPerSideG: null,
	sides: null,
	bouts: null
};

describe('timed exercises in a workout', () => {
	it('shows the duration target and logs sets as time', async () => {
		const detail = await startCoreWorkout();
		const [plank, bench] = detail.exercises;

		await workouts.logWorkoutSet({
			id: crypto.randomUUID(),
			sessionExerciseId: plank.id,
			...setInput,
			reps: null,
			durationSeconds: 50
		});
		const after = (await workouts.getActiveWorkoutDetail())!;

		expect(plank).toMatchObject({
			name: 'Plank',
			measure: 'duration',
			target: { setCount: 3, durationSeconds: 45, minReps: null }
		});
		expect(bench).toMatchObject({ measure: 'reps', target: { minReps: 8, maxReps: 10 } });
		expect(after.exercises[0].sets[0]).toMatchObject({ reps: null, durationSeconds: 50 });
	});

	it('refuses reps for a timed exercise and time for a rep exercise', async () => {
		const [plank, bench] = (await workouts.getActiveWorkoutDetail())!.exercises;

		await expect(
			workouts.logWorkoutSet({
				id: crypto.randomUUID(),
				sessionExerciseId: plank.id,
				...setInput,
				reps: 10,
				durationSeconds: null
			})
		).rejects.toThrow(/timed/);
		await expect(
			workouts.logWorkoutSet({
				id: crypto.randomUUID(),
				sessionExerciseId: bench.id,
				...setInput,
				reps: null,
				durationSeconds: 30
			})
		).rejects.toThrow(/reps/);
	});

	it('corrects a timed set and records the longest hold', async () => {
		const [plank] = (await workouts.getActiveWorkoutDetail())!.exercises;
		const logged = plank.sets[0];

		await workouts.updateWorkoutSet({
			id: logged.id,
			...setInput,
			reps: null,
			durationSeconds: 75
		});
		await workouts.finishActiveWorkout({
			energyAfter: null,
			difficulty: null,
			painLevel: null,
			bodyWeightG: null,
			satisfaction: null,
			reflection: null
		});
		const records = await workouts.getPersonalRecords();
		const progress = await workouts.getExerciseProgress(PLANK);

		expect(records.find((record) => record.exerciseId === PLANK)).toMatchObject({
			measure: 'duration',
			maxDurationSeconds: 75
		});
		expect(progress?.exercise.measure).toBe('duration');
		expect(progress?.sessions[0].sets[0]).toMatchObject({
			durationSeconds: 75,
			estimated1rmG: null
		});
	});
});

describe('broken sets', () => {
	it('logs a set done in bouts and keeps records to the longest unbroken hold', async () => {
		await workouts.startWorkout();
		const [plank] = (await workouts.getActiveWorkoutDetail())!.exercises;

		await workouts.logWorkoutSet({
			id: crypto.randomUUID(),
			sessionExerciseId: plank.id,
			...setInput,
			reps: null,
			durationSeconds: 80,
			bouts: [40, 40]
		});
		const logged = (await workouts.getActiveWorkoutDetail())!.exercises[0].sets[0];
		await workouts.finishActiveWorkout({
			energyAfter: null,
			difficulty: null,
			painLevel: null,
			bodyWeightG: null,
			satisfaction: null,
			reflection: null
		});
		const records = await workouts.getPersonalRecords();
		const progress = await workouts.getExerciseProgress(PLANK);

		expect(logged).toMatchObject({ durationSeconds: 80, bouts: [40, 40] });
		// The earlier unbroken 75 s hold is still the record; 40+40 is not a longer hold.
		expect(records.find((record) => record.exerciseId === PLANK)?.maxDurationSeconds).toBe(75);
		expect(progress?.sessions[0].sets[0]).toMatchObject({ bouts: [40, 40] });
	});

	it('restores the bouts when an undone set is logged again', async () => {
		await workouts.startWorkout();
		const [plank] = (await workouts.getActiveWorkoutDetail())!.exercises;
		const id = crypto.randomUUID();
		await workouts.logWorkoutSet({
			id,
			sessionExerciseId: plank.id,
			...setInput,
			reps: null,
			durationSeconds: 30,
			bouts: [10, 10, 10]
		});

		const removed = await workouts.deleteLatestWorkoutSet(id);

		expect(removed).toMatchObject({ durationSeconds: 30, bouts: [10, 10, 10] });
	});
});
