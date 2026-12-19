import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const PUSHUPS = '47fc3e35-c8db-53b3-8d6b-c6f04e6a7876';
const INCLINE_PUSHUP = '40bec291-1027-51c6-bf6c-39bd37b2e5e7';
const PLANK = '96aab32c-f313-5674-9af4-7384a124100f';
const DEAD_BUG = 'd63c0648-b83b-5aa7-ae15-4188a6747076';

const directory = mkdtempSync(join(tmpdir(), 'ascend-offline-replay-'));
let plans: typeof import('$lib/server/training/plans');
let workouts: typeof import('./service');
let flow: typeof import('./flow');
let planDayId = '';
let plannedPushupId = '';
let plannedPlankId = '';

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	plans = await import('$lib/server/training/plans');
	workouts = await import('./service');
	flow = await import('./flow');

	const plan = await plans.createPlan({
		name: 'Offline Plan',
		dayCount: 1,
		activate: true,
		coachNotes: null
	});
	const day = (await plans.getPlanEditor(plan.id))!.days[0];
	planDayId = day.id;
	const pushup = await plans.addPlanExercise({
		planDayId: day.id,
		exerciseId: PUSHUPS,
		setCount: 3,
		restSeconds: 90,
		minReps: 8,
		maxReps: 12,
		durationSeconds: null,
		targetRir: 2,
		notes: 'Control the lowering'
	});
	const plank = await plans.addPlanExercise({
		planDayId: day.id,
		exerciseId: PLANK,
		setCount: 2,
		restSeconds: 60,
		minReps: null,
		maxReps: null,
		durationSeconds: 45,
		targetRir: null,
		notes: null
	});
	plannedPushupId = pushup.id;
	plannedPlankId = plank.id;
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe('starter pack and idempotent offline workout replay', () => {
	it('hydrates starter pack with plan templates, substitution unilateral flags, settings, bars, and plates', async () => {
		const pack = await workouts.getWorkoutStarterPack();
		expect(pack.plan?.name).toBe('Offline Plan');
		expect(pack.nextDayId).toBe(planDayId);
		expect(pack.days[0].exercises).toHaveLength(2);
		expect(pack.days[0].exercises[0]).toMatchObject({
			plannedExerciseId: plannedPushupId,
			name: 'Pushups',
			restSeconds: 90,
			target: { setCount: 3, minReps: 8, maxReps: 12 }
		});
		expect(pack.substitutionOptions.length).toBeGreaterThan(10);
		expect(typeof pack.substitutionOptions[0].unilateral).toBe('boolean');
		expect(pack.homeSuggestionIds.length).toBeGreaterThan(0);
		expect(pack.settings).toBeTruthy();
	});

	it('replays a full offline gym workout with client IDs and timestamps idempotently', async () => {
		const sessionId = crypto.randomUUID();
		const pushupSeId = crypto.randomUUID();
		const plankSeId = crypto.randomUUID();
		const extraSeId = crypto.randomUUID();
		const replacementSeId = crypto.randomUUID();
		const set1Id = crypto.randomUUID();
		const set2Id = crypto.randomUUID();
		const deletedSetId = crypto.randomUUID();

		const startedAt = 1_700_000_000_000;
		const warmupStartAt = startedAt + 10_000;
		const warmupEndAt = startedAt + 300_000;
		const set1At = startedAt + 400_000;
		const switchAt = startedAt + 500_000;
		const set2At = startedAt + 600_000;
		const skipAt = startedAt + 650_000;
		const endedAt = startedAt + 1_800_000;

		const replay = async () => {
			await workouts.startWorkout({
				id: sessionId,
				planDayId,
				startedAt,
				exerciseIds: {
					[plannedPushupId]: pushupSeId,
					[plannedPlankId]: plankSeId
				}
			});
			await flow.updateWarmup({ sessionId, action: 'start', at: warmupStartAt });
			await flow.updateWarmup({ sessionId, action: 'finish', at: warmupEndAt });
			await workouts.updateActiveWorkoutSession({
				sessionId,
				energyBefore: 4,
				sleepHours: 7.5,
				soreness: 2,
				motivation: 5,
				notes: 'Offline check-in'
			});
			await workouts.logWorkoutSet({
				id: set1Id,
				sessionId,
				sessionExerciseId: pushupSeId,
				completedAt: set1At,
				reps: 10,
				durationSeconds: null,
				bouts: null,
				displayWeightG: 5000,
				type: 'working',
				rir: 2,
				rpeX10: null,
				notes: null,
				barId: null,
				platesPerSideG: null,
				sides: {
					right: { weightG: 5000, reps: 10, durationSeconds: null },
					left: { weightG: 5000, reps: 9, durationSeconds: null }
				}
			});
			await flow.substituteWorkoutExercise({
				sessionId,
				sessionExerciseId: pushupSeId,
				exerciseId: INCLINE_PUSHUP,
				reason: 'Switched mid-way offline',
				replacementId: replacementSeId,
				at: switchAt
			});
			await workouts.logWorkoutSet({
				id: set2Id,
				sessionId,
				sessionExerciseId: replacementSeId,
				completedAt: set2At,
				reps: 12,
				durationSeconds: null,
				bouts: null,
				displayWeightG: 0,
				type: 'working',
				rir: 1,
				rpeX10: null,
				notes: null,
				barId: null,
				platesPerSideG: null,
				sides: null
			});
			await workouts.updateWorkoutSet({
				id: set2Id,
				sessionId,
				reps: 14,
				durationSeconds: null,
				bouts: null,
				displayWeightG: 0,
				type: 'working',
				rir: 1,
				rpeX10: null,
				notes: 'Edited offline',
				barId: null,
				platesPerSideG: null,
				sides: null
			});
			await workouts.deleteLatestWorkoutSet(deletedSetId, { sessionId, allowMissing: true });
			await flow.addWorkoutExercise({ id: extraSeId, sessionId, exerciseId: DEAD_BUG });
			await flow.removeWorkoutExercise({ sessionId, sessionExerciseId: extraSeId });
			await workouts.setWorkoutExerciseSkipped({
				sessionId,
				sessionExerciseId: plankSeId,
				skipped: true,
				reason: 'time',
				at: skipAt
			});
			await workouts.finishActiveWorkout({
				sessionId,
				endedAt,
				energyAfter: 3,
				difficulty: 4,
				painLevel: 'none',
				bodyWeightG: 80_000,
				satisfaction: 5,
				reflection: 'Finished offline'
			});
		};

		await replay();
		// Replay the exact same sequence a second time to verify full idempotency.
		await replay();

		const saved = (await workouts.getWorkoutSessionDetail(sessionId))!;
		expect(saved).toMatchObject({
			id: sessionId,
			status: 'completed',
			startedAt,
			warmupStartedAt: warmupStartAt,
			warmupEndedAt: warmupEndAt,
			endedAt,
			leftAt: endedAt,
			energyBefore: 4,
			reflection: 'Finished offline'
		});
		expect(saved.exercises.map((e) => e.id)).toEqual([pushupSeId, replacementSeId, plankSeId]);
		expect(saved.exercises[0].sets).toHaveLength(1);
		expect(saved.exercises[0].sets[0].sides).toEqual({
			right: { weightG: 5000, reps: 10, durationSeconds: null },
			left: { weightG: 5000, reps: 9, durationSeconds: null }
		});
		expect(saved.exercises[1].sets[0]).toMatchObject({
			id: set2Id,
			reps: 14,
			notes: 'Edited offline'
		});
		expect(saved.exercises[2]).toMatchObject({ isSkipped: 1, skipReason: 'time' });
	});

	it('replays offline home workout start and finish idempotently with client timestamps', async () => {
		const sessionId = crypto.randomUUID();
		const exId = crypto.randomUUID();
		const setId = crypto.randomUUID();
		const startedAt = 1_700_010_000_000;
		const endedAt = startedAt + 600_000;

		const run = async () => {
			await workouts.startHomeWorkout({ id: sessionId, startedAt });
			await flow.addWorkoutExercise({ id: exId, sessionId, exerciseId: PLANK });
			await workouts.logWorkoutSet({
				id: setId,
				sessionId,
				sessionExerciseId: exId,
				completedAt: startedAt + 120_000,
				reps: null,
				durationSeconds: 45,
				bouts: null,
				displayWeightG: 0,
				type: 'working',
				rir: null,
				rpeX10: null,
				notes: null,
				barId: null,
				platesPerSideG: null,
				sides: null
			});
			return workouts.finishActiveWorkout({
				sessionId,
				endedAt,
				energyAfter: null,
				difficulty: null,
				painLevel: null,
				bodyWeightG: null,
				satisfaction: 4,
				reflection: null
			});
		};

		const first = await run();
		const second = await run();
		expect(second).toEqual(first);
		const detail = (await workouts.getWorkoutSessionDetail(sessionId))!;
		expect(detail).toMatchObject({ kind: 'home', startedAt, endedAt, status: 'completed' });
	});

	it('never cancels a newer active workout when replaying cancelActiveWorkout with an older sessionId', async () => {
		const oldId = crypto.randomUUID();
		const newId = crypto.randomUUID();
		await workouts.startHomeWorkout({ id: oldId, startedAt: 1_700_020_000_000 });
		await flow.cancelActiveWorkout({ sessionId: oldId });
		// Replay again when already absent -> succeeds idempotently.
		await expect(flow.cancelActiveWorkout({ sessionId: oldId })).resolves.toEqual({ id: oldId });

		await workouts.startHomeWorkout({ id: newId, startedAt: 1_700_030_000_000 });
		await flow.cancelActiveWorkout({ sessionId: oldId });
		expect((await workouts.getActiveWorkout())?.id).toBe(newId);
		await flow.cancelActiveWorkout({ sessionId: newId });
	});
});
