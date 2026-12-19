import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyBests } from '$lib/domain/records';
import type { ActiveWorkout } from '$lib/domain/offline-workout';

vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {})
}));

const remoteMocks = vi.hoisted(() => ({
	startActiveWorkout: vi.fn(),
	startHomeWorkoutSession: vi.fn(),
	getActiveWorkoutDetailData: vi.fn(),
	getWorkoutStarterPackData: vi.fn(),
	setWarmup: vi.fn(),
	addExerciseToWorkout: vi.fn(),
	removeExerciseFromWorkout: vi.fn(),
	toggleExerciseSkipped: vi.fn(),
	replaceWorkoutExercise: vi.fn(),
	logSet: vi.fn(),
	editWorkoutSet: vi.fn(),
	removeLatestWorkoutSet: vi.fn(),
	saveWorkoutSessionDetails: vi.fn(),
	finishWorkout: vi.fn(),
	cancelWorkout: vi.fn()
}));

vi.mock('$lib/features/workouts/workouts.remote', () => remoteMocks);

import {
	clearLocalAscendData,
	listQueuedWorkoutActions,
	listQueuedWorkoutSets,
	loadOfflineWorkoutStorage,
	migrateLegacyPendingSets,
	queueWorkoutSet,
	saveActiveWorkoutSnapshot
} from './workoutQueue';
import { offlineWorkout } from './workoutSync.svelte';

function sampleWorkout(id = 'sess-1'): ActiveWorkout {
	return {
		id,
		trainingPlanId: 'plan-1',
		trainingPlanDayId: 'day-1',
		scheduledDate: 1000,
		arrivedAt: 1000,
		startedAt: 1000,
		endedAt: null,
		leftAt: null,
		bodyWeightG: null,
		energyBefore: null,
		energyAfter: null,
		difficulty: null,
		sleepHours: null,
		soreness: null,
		motivation: null,
		painLevel: null,
		notes: null,
		warmupStartedAt: null,
		warmupEndedAt: 1200,
		satisfaction: null,
		reflection: null,
		kind: 'gym',
		status: 'active',
		createdAt: 1000,
		updatedAt: 1000,
		planName: 'Month 1',
		dayName: 'Day 1',
		substitutionOptions: [
			{
				id: 'ex-1',
				name: 'Bench Press',
				loadType: 'barbell',
				measure: 'reps',
				unilateral: false,
				category: 'strength',
				equipmentCategory: 'barbell',
				level: 'intermediate',
				defaultRestSeconds: 120,
				isLibrary: true,
				primaryMuscles: ['Chest'],
				secondaryMuscles: []
			}
		],
		homeSuggestionIds: [],
		exercises: [
			{
				id: 'se-1',
				exerciseId: 'ex-1',
				position: 0,
				name: 'Bench Press',
				loadType: 'barbell',
				measure: 'reps',
				unilateral: false,
				restSeconds: 120,
				supersetGroup: null,
				plannedExerciseId: 'pe-1',
				continuedFromId: null,
				targetRir: 2,
				coachCue: null,
				substitutedForExerciseId: null,
				substitutionReason: null,
				isSkipped: 0,
				skipReason: null,
				bests: emptyBests(),
				target: {
					setCount: 3,
					minReps: 8,
					maxReps: 10,
					durationSeconds: null,
					targetRir: 2,
					cue: null
				},
				originalName: null,
				sets: [],
				previousSets: [],
				planned: true,
				continuedBy: null
			}
		]
	};
}

describe('legacy v2 migration and serialized FIFO sync', () => {
	beforeEach(async () => {
		vi.clearAllMocks();
		await clearLocalAscendData();
	});

	it('migrates legacy pending-workout-sets into workout-actions and merges missing sets without duplication', async () => {
		const workout = sampleWorkout('sess-legacy');
		workout.exercises[0].sets.push({
			id: 'set-existing',
			position: 0,
			type: 'working',
			reps: 10,
			durationSeconds: null,
			bouts: null,
			displayWeightG: 60_000,
			rir: null,
			rpeX10: null,
			notes: null,
			barId: null,
			plateConfigurationJson: null,
			sides: null
		});
		await saveActiveWorkoutSnapshot(workout);
		await queueWorkoutSet({
			id: 'set-existing',
			sessionId: 'sess-legacy',
			sessionExerciseId: 'se-1',
			reps: 10,
			durationSeconds: null,
			bouts: null,
			displayWeightG: 60_000,
			type: 'working',
			rir: null,
			rpeX10: null,
			notes: null,
			barId: null,
			platesPerSideG: null,
			sides: null,
			queuedAt: 2000
		});
		await queueWorkoutSet({
			id: 'set-new',
			sessionId: 'sess-legacy',
			sessionExerciseId: 'se-1',
			reps: 8,
			durationSeconds: null,
			bouts: null,
			displayWeightG: 62_500,
			type: 'working',
			rir: 1,
			rpeX10: null,
			notes: 'Felt strong',
			barId: null,
			platesPerSideG: null,
			sides: null,
			queuedAt: 2500
		});

		const migrated = await migrateLegacyPendingSets();
		expect(migrated).toBe(2);
		expect(await listQueuedWorkoutSets()).toEqual([]);

		const loaded = await loadOfflineWorkoutStorage();
		expect(loaded.actions.map((a) => (a.type === 'log_set' ? a.set.id : ''))).toEqual([
			'set-existing',
			'set-new'
		]);
		expect(loaded.activeRecord?.workout.exercises[0].sets.map((s) => s.id)).toEqual([
			'set-existing',
			'set-new'
		]);
	});

	it('serializes in-flight log_set followed immediately by delete_set in strict FIFO order', async () => {
		const order: string[] = [];
		let releaseFirst!: () => void;
		const firstCallStarted = new Promise<void>((resolve) => {
			remoteMocks.logSet.mockImplementation(
				(input: { id: string }) =>
					new Promise((done) => {
						order.push(`log:${input.id}`);
						resolve();
						releaseFirst = () => done({ id: input.id });
					})
			);
		});
		remoteMocks.removeLatestWorkoutSet.mockImplementation(async (input: { id: string }) => {
			order.push(`delete:${input.id}`);
			return null;
		});
		remoteMocks.getWorkoutStarterPackData.mockResolvedValue({
			plan: null,
			nextDayId: null,
			restDay: null,
			lastSession: null,
			lastHomeWorkout: null,
			days: [],
			substitutionOptions: [],
			exerciseHistory: {},
			homeSuggestionIds: [],
			settings: null,
			bars: [],
			plates: [],
			cachedAt: Date.now()
		});

		const workout = sampleWorkout('sess-fifo');
		const originalNavigator = globalThis.navigator;
		Object.defineProperty(globalThis, 'navigator', {
			configurable: true,
			value: { onLine: true }
		});
		try {
			await offlineWorkout.ensureHydrated();
			offlineWorkout.reconcileWithServer(workout);

			const logged = await offlineWorkout.logSet(
				workout,
				{
					sessionExerciseId: 'se-1',
					reps: 10,
					durationSeconds: null,
					bouts: null,
					displayWeightG: 60_000,
					type: 'working',
					rir: 2,
					rpeX10: null,
					notes: null,
					barId: null,
					platesPerSideG: null,
					sides: null
				},
				[]
			);
			await firstCallStarted;

			// Delete immediately while log_set is still in-flight!
			await offlineWorkout.deleteSet(logged.workout, logged.id);
			expect(order).toEqual([`log:${logged.id}`]);

			releaseFirst();
			await new Promise((r) => setTimeout(r, 20));
			await offlineWorkout.syncQueue();

			expect(order).toEqual([`log:${logged.id}`, `delete:${logged.id}`]);
			expect(remoteMocks.removeLatestWorkoutSet).toHaveBeenCalledWith({
				id: logged.id,
				sessionId: 'sess-fifo',
				allowMissing: true
			});
			expect(await listQueuedWorkoutActions()).toEqual([]);
		} finally {
			Object.defineProperty(globalThis, 'navigator', {
				configurable: true,
				value: originalNavigator
			});
		}
	});
});
