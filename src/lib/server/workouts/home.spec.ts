import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import upstream from '$lib/server/library/catalog/exercise-library.json';
import { ascendAdditions } from '$lib/server/library/catalog/ascend-additions';
import type { CatalogExercise } from '$lib/server/library/catalog/plan';

// Library ids are stable (see scripts/build-exercise-library.mjs and ascend-additions.ts).
const PLANK = '96aab32c-f313-5674-9af4-7384a124100f';
const DEAD_BUG = 'd63c0648-b83b-5aa7-ae15-4188a6747076';
const BIRD_DOG = '6efdc75f-88f0-431b-b22d-f9d8155f5805';
const PUSHUPS = '47fc3e35-c8db-53b3-8d6b-c6f04e6a7876';

const directory = mkdtempSync(join(tmpdir(), 'ascend-home-'));
let plans: typeof import('$lib/server/training/plans');
let workouts: typeof import('./service');
let flow: typeof import('./flow');
let home: typeof import('./home');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	plans = await import('$lib/server/training/plans');
	workouts = await import('./service');
	flow = await import('./flow');
	home = await import('./home');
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
	bouts: null
};
const log = (
	sessionExerciseId: string,
	amount: { reps: number | null; durationSeconds: number | null }
) => workouts.logWorkoutSet({ id: crypto.randomUUID(), sessionExerciseId, ...setInput, ...amount });
const finishDetails = {
	energyAfter: null,
	difficulty: null,
	painLevel: null,
	bodyWeightG: null,
	satisfaction: null,
	reflection: null
};
const detail = async () => (await workouts.getActiveWorkoutDetail())!;
const libraryIdOf = (id: string) =>
	[...(upstream as CatalogExercise[]), ...ascendAdditions].find((exercise) => exercise.id === id)
		?.libraryId;

describe('home starter routine', () => {
	it('only names exercises that are in the bundled library', () => {
		const libraryIds = new Set(
			[...(upstream as CatalogExercise[]), ...ascendAdditions].map((exercise) => exercise.libraryId)
		);
		expect(home.HOME_STARTER_LIBRARY_IDS.filter((id) => !libraryIds.has(id))).toEqual([]);
	});
});

describe('a home workout', () => {
	it('starts without any plan, exercises or warm-up step', async () => {
		const session = await workouts.startHomeWorkout();
		const started = await detail();

		expect(session).toMatchObject({ kind: 'home', trainingPlanId: null, trainingPlanDayId: null });
		expect(started).toMatchObject({
			kind: 'home',
			planName: null,
			dayName: null,
			exercises: [],
			warmupStartedAt: null,
			warmupEndedAt: null
		});
		expect(await workouts.startHomeWorkout()).toMatchObject({ id: session.id });
	});

	it('offers the home routine for one-tap adding, in order', async () => {
		const suggested = (await detail()).homeSuggestionIds;

		expect(suggested.map(libraryIdOf)).toEqual(home.HOME_STARTER_LIBRARY_IDS);
	});

	it('logs timed and counted sets and stops suggesting what was added', async () => {
		const plank = await flow.addWorkoutExercise({ exerciseId: PLANK });
		const deadBug = await flow.addWorkoutExercise({ exerciseId: DEAD_BUG });
		await log(plank.id, { reps: null, durationSeconds: 45 });
		await log(plank.id, { reps: null, durationSeconds: 40 });
		await log(deadBug.id, { reps: 10, durationSeconds: null });
		const workout = await detail();

		expect(workout.exercises).toMatchObject([
			{ name: 'Plank', planned: false, target: null, sets: [{ durationSeconds: 45 }, {}] },
			{ name: 'Dead Bug', planned: false, target: null, sets: [{ reps: 10 }] }
		]);
		expect(workout.homeSuggestionIds).not.toContain(PLANK);
		expect(workout.homeSuggestionIds).not.toContain(DEAD_BUG);
		expect(workout.homeSuggestionIds[0]).toBe(BIRD_DOG);
	});

	it('cannot run alongside a gym workout', async () => {
		await expect(workouts.startWorkout()).rejects.toThrow(/home workout/);
	});

	it('is kept in history as a home workout with what was done', async () => {
		const { id } = await workouts.finishActiveWorkout(finishDetails);
		const [entry] = await workouts.getWorkoutHistory();
		const summary = await workouts.getWorkoutSessionDetail(id);
		const plankHistory = await workouts.getExerciseProgress(PLANK);

		expect(entry).toMatchObject({
			id,
			kind: 'home',
			name: 'Home workout',
			exerciseNames: ['Plank', 'Dead Bug'],
			setCount: 3
		});
		expect(summary).toMatchObject({ kind: 'home', name: 'Home workout', planName: null });
		expect(plankHistory?.sessions[0]).toMatchObject({ id, name: 'Home workout' });
		expect(home.getLastHomeWorkout()).toMatchObject({
			id,
			exerciseNames: ['Plank', 'Dead Bug'],
			setCount: 3
		});
	});

	it('suggests what was done at home before, most recent first', async () => {
		await workouts.startHomeWorkout();
		const deadBug = await flow.addWorkoutExercise({ exerciseId: DEAD_BUG });
		await log(deadBug.id, { reps: 12, durationSeconds: null });
		await workouts.finishActiveWorkout(finishDetails);
		await workouts.startHomeWorkout();
		const suggested = (await detail()).homeSuggestionIds;

		expect(suggested.slice(0, 3)).toEqual([DEAD_BUG, PLANK, BIRD_DOG]);
		await flow.cancelActiveWorkout();
	});

	it('cannot be finished empty, only cancelled', async () => {
		await workouts.startHomeWorkout();
		const plank = await flow.addWorkoutExercise({ exerciseId: PLANK });

		await expect(workouts.finishActiveWorkout(finishDetails)).rejects.toThrow(/at least one set/);
		await flow.removeWorkoutExercise({ sessionExerciseId: plank.id });
		await flow.cancelActiveWorkout();
		expect(await workouts.getActiveWorkout()).toBeNull();
	});
});

describe('home workouts and the gym plan', () => {
	it('leave the plan rotation and last gym workout alone', async () => {
		const plan = await plans.createPlan({
			name: 'Month 1',
			dayCount: 2,
			activate: true,
			coachNotes: null
		});
		const [day1, day2] = (await plans.getPlanEditor(plan.id))!.days;
		await plans.addPlanExercise({
			planDayId: day1.id,
			exerciseId: PUSHUPS,
			setCount: 3,
			restSeconds: 90,
			minReps: 8,
			maxReps: 12,
			durationSeconds: null,
			targetRir: null,
			notes: null
		});
		const gym = await workouts.startWorkout();
		const pushups = (await detail()).exercises[0];
		await log(pushups.id, { reps: 10, durationSeconds: null });
		await workouts.finishActiveWorkout(finishDetails);

		await workouts.startHomeWorkout();
		const plank = await flow.addWorkoutExercise({ exerciseId: PLANK });
		await log(plank.id, { reps: null, durationSeconds: 60 });
		await workouts.finishActiveWorkout(finishDetails);
		const today = await workouts.resolveToday();

		expect(gym.trainingPlanDayId).toBe(day1.id);
		expect(today.nextDay?.id).toBe(day2.id);
		expect(today.lastSession?.id).toBe(gym.id);
	});

	it('cannot start while a gym workout is running', async () => {
		await workouts.startWorkout();

		await expect(workouts.startHomeWorkout()).rejects.toThrow(/gym workout/);
		await flow.cancelActiveWorkout();
	});
});
