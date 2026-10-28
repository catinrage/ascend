import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Library ids are stable (see scripts/build-exercise-library.mjs).
const PUSHUPS = '47fc3e35-c8db-53b3-8d6b-c6f04e6a7876';
const INCLINE_PUSHUP = '40bec291-1027-51c6-bf6c-39bd37b2e5e7';
const PLANK = '96aab32c-f313-5674-9af4-7384a124100f';

const directory = mkdtempSync(join(tmpdir(), 'ascend-flow-'));
let plans: typeof import('$lib/server/training/plans');
let workouts: typeof import('./service');
let flow: typeof import('./flow');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	plans = await import('$lib/server/training/plans');
	workouts = await import('./service');
	flow = await import('./flow');
	const plan = await plans.createPlan({
		name: 'Month 1',
		dayCount: 1,
		activate: true,
		coachNotes: null
	});
	const day = (await plans.getPlanEditor(plan.id))!.days[0];
	await plans.addPlanExercise({
		planDayId: day.id,
		exerciseId: PUSHUPS,
		setCount: 3,
		restSeconds: 90,
		minReps: 8,
		maxReps: 12,
		durationSeconds: null,
		targetRir: null,
		notes: null
	});
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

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
const log = (
	sessionExerciseId: string,
	amount: { reps: number | null; durationSeconds: number | null }
) => workouts.logWorkoutSet({ id: crypto.randomUUID(), sessionExerciseId, ...setInput, ...amount });
const detail = async () => (await workouts.getActiveWorkoutDetail())!;

describe('a workout from warm-up to finish', () => {
	it('starts in the warm-up step and times the warm-up', async () => {
		await workouts.startWorkout();
		const fresh = await detail();

		await flow.updateWarmup({ action: 'start' });
		const warming = await detail();
		await flow.updateWarmup({ action: 'finish' });
		const warmed = await detail();

		expect(fresh).toMatchObject({ warmupStartedAt: null, warmupEndedAt: null });
		expect(warming.warmupStartedAt).toEqual(expect.any(Number));
		expect(warming.warmupEndedAt).toBeNull();
		expect(warmed.warmupEndedAt).toBeGreaterThanOrEqual(warmed.warmupStartedAt!);
	});

	it('switches to an easier exercise mid-way and keeps counting the planned sets', async () => {
		const [pushups] = (await detail()).exercises;
		await log(pushups.id, { reps: 6, durationSeconds: null });

		await flow.substituteWorkoutExercise({
			sessionExerciseId: pushups.id,
			exerciseId: INCLINE_PUSHUP,
			reason: 'Could not do full push-ups'
		});
		const [original, incline] = (await detail()).exercises;
		await log(incline.id, { reps: 10, durationSeconds: null });
		const after = (await detail()).exercises;

		expect(original).toMatchObject({ name: 'Pushups', continuedBy: 'Incline Push-Up' });
		expect(original.sets).toHaveLength(1);
		expect(incline).toMatchObject({
			name: 'Incline Push-Up',
			originalName: 'Pushups',
			substitutionReason: 'Could not do full push-ups',
			target: { setCount: 2, minReps: 8 }
		});
		expect(after[1].sets[0]).toMatchObject({ reps: 10, position: 0 });
	});

	it('adds an exercise that was not planned and removes it again if added by mistake', async () => {
		const added = await flow.addWorkoutExercise({ exerciseId: PLANK });
		const withPlank = (await detail()).exercises;
		await flow.removeWorkoutExercise({ sessionExerciseId: added.id });
		const removed = (await detail()).exercises;
		const again = await flow.addWorkoutExercise({ exerciseId: PLANK });
		await log(again.id, { reps: null, durationSeconds: 30 });

		expect(withPlank.at(-1)).toMatchObject({
			name: 'Plank',
			planned: false,
			target: null,
			restSeconds: 90
		});
		expect(removed.map((exercise) => exercise.name)).not.toContain('Plank');
		await expect(flow.removeWorkoutExercise({ sessionExerciseId: again.id })).rejects.toThrow(
			/logged sets/
		);
		await expect(
			flow.removeWorkoutExercise({ sessionExerciseId: withPlank[0].id })
		).rejects.toThrow(/Skip/);
	});

	it('records satisfaction and shows each set against the plan in history', async () => {
		const { id } = await workouts.finishActiveWorkout({
			energyAfter: null,
			difficulty: null,
			painLevel: null,
			bodyWeightG: null,
			satisfaction: 4,
			reflection: 'Push-ups are still hard; incline felt good.'
		});
		const history = (await workouts.getWorkoutSessionDetail(id))!;
		const [pushups, incline, plank] = history.exercises;

		expect(history).toMatchObject({
			satisfaction: 4,
			reflection: expect.stringContaining('incline')
		});
		expect(history.warmupEndedAt).toEqual(expect.any(Number));
		expect(pushups).toMatchObject({ planned: true, target: { setCount: 3, minReps: 8 } });
		expect(pushups.sets[0].targetMet).toBe(false);
		expect(incline.sets[0].targetMet).toBe(true);
		expect(plank).toMatchObject({ planned: false, target: null });
		expect(plank.sets[0].targetMet).toBeNull();
	});
});

describe('skipping the warm-up', () => {
	it('ends the warm-up step without a warm-up time', async () => {
		await workouts.startWorkout();

		await flow.updateWarmup({ action: 'skip' });

		expect(await detail()).toMatchObject({
			warmupStartedAt: null,
			warmupEndedAt: expect.any(Number)
		});
	});
});

describe('cancelling a workout started by accident', () => {
	it('deletes the session and anything logged in it, leaving no history', async () => {
		const active = await detail();
		await log(active.exercises[0].id, { reps: 8, durationSeconds: null });
		const historyBefore = await workouts.getWorkoutHistory();

		await flow.cancelActiveWorkout();

		expect(await workouts.getActiveWorkout()).toBeNull();
		expect(await workouts.getWorkoutSessionDetail(active.id)).toBeNull();
		expect(await workouts.getWorkoutHistory()).toEqual(historyBefore);
		await expect(flow.cancelActiveWorkout()).rejects.toThrow(/no workout/i);
	});
});
