import { describe, expect, it } from 'vitest';
import { emptyBests } from '$lib/domain/records';
import {
	applyAddExercise,
	applyDeleteLatestSet,
	applyLogSet,
	applyRemoveExercise,
	applySkipExercise,
	applySubstituteExercise,
	applyUpdateSessionDetails,
	applyUpdateSet,
	applyWarmup,
	buildOfflineTodayView,
	buildOfflineTrainOverview,
	coalesceCancelWorkout,
	coalesceDeleteSet,
	coalesceFinishWorkout,
	coalesceLogSet,
	coalesceRemoveExercise,
	coalesceUpdateSession,
	coalesceUpdateSet,
	createOfflineGymWorkout,
	createOfflineHomeWorkout,
	nextActionSeq,
	unsyncedSetIdsForSession,
	validateFinishWorkout,
	type QueuedWorkoutAction,
	type SetInputValues,
	type WorkoutStarterPack
} from './offline-workout';

const EX_PUSHUP = '11111111-1111-4111-8111-111111111111';
const EX_INCLINE = '22222222-2222-4222-8222-222222222222';
const EX_KNEE = '33333333-3333-4333-8333-333333333333';
const EX_PLANK = '44444444-4444-4444-8444-444444444444';
const EX_CURL = '55555555-5555-4555-8555-555555555555';
const EX_ASSIST = '66666666-6666-4666-8666-666666666666';
const DAY_1 = 'aaaa1111-1111-4111-8111-111111111111';
const DAY_2 = 'aaaa2222-2222-4222-8222-222222222222';
const PLAN_ID = 'bbbb1111-1111-4111-8111-111111111111';
const PE_PUSHUP = 'cccc1111-1111-4111-8111-111111111111';
const PE_CURL = 'cccc2222-2222-4222-8222-222222222222';

function makeStarterPack(overrides: Partial<WorkoutStarterPack> = {}): WorkoutStarterPack {
	return {
		plan: { id: PLAN_ID, name: 'Month 1', scheduleMode: 'sequential' },
		nextDayId: DAY_1,
		restDay: null,
		lastSession: null,
		lastHomeWorkout: null,
		days: [
			{
				id: DAY_1,
				name: 'Day 1',
				title: 'Upper',
				position: 0,
				weekday: null,
				exercises: [
					{
						plannedExerciseId: PE_PUSHUP,
						exerciseId: EX_PUSHUP,
						position: 0,
						name: 'Pushups',
						loadType: 'bodyweight',
						measure: 'reps',
						unilateral: false,
						plannedUnilateral: false,
						restSeconds: 90,
						supersetGroup: null,
						targetRir: 2,
						coachCue: 'Full ROM',
						target: {
							setCount: 3,
							minReps: 8,
							maxReps: 12,
							durationSeconds: null,
							targetRir: 2,
							cue: 'Full ROM'
						},
						bests: emptyBests(),
						previousSets: []
					},
					{
						plannedExerciseId: PE_CURL,
						exerciseId: EX_CURL,
						position: 1,
						name: 'Concentration Curl',
						loadType: 'dumbbell_per_hand',
						measure: 'reps',
						unilateral: true,
						plannedUnilateral: false,
						restSeconds: 60,
						supersetGroup: null,
						targetRir: null,
						coachCue: null,
						target: {
							setCount: 3,
							minReps: 10,
							maxReps: 12,
							durationSeconds: null,
							targetRir: null,
							cue: null
						},
						bests: emptyBests(),
						previousSets: []
					}
				]
			},
			{
				id: DAY_2,
				name: 'Day 2',
				title: 'Core',
				position: 1,
				weekday: null,
				exercises: []
			}
		],
		substitutionOptions: [
			{
				id: EX_PUSHUP,
				name: 'Pushups',
				loadType: 'bodyweight',
				measure: 'reps',
				unilateral: false,
				category: 'strength',
				equipmentCategory: 'bodyweight',
				level: 'beginner',
				defaultRestSeconds: 90,
				isLibrary: true,
				primaryMuscles: ['Chest'],
				secondaryMuscles: ['Triceps']
			},
			{
				id: EX_INCLINE,
				name: 'Incline Push-Up',
				loadType: 'bodyweight',
				measure: 'reps',
				unilateral: false,
				category: 'strength',
				equipmentCategory: 'bodyweight',
				level: 'beginner',
				defaultRestSeconds: 75,
				isLibrary: true,
				primaryMuscles: ['Chest'],
				secondaryMuscles: ['Triceps']
			},
			{
				id: EX_KNEE,
				name: 'Knee Push-Up',
				loadType: 'bodyweight',
				measure: 'reps',
				unilateral: false,
				category: 'strength',
				equipmentCategory: 'bodyweight',
				level: 'beginner',
				defaultRestSeconds: 60,
				isLibrary: true,
				primaryMuscles: ['Chest'],
				secondaryMuscles: []
			},
			{
				id: EX_PLANK,
				name: 'Plank',
				loadType: 'bodyweight',
				measure: 'duration',
				unilateral: false,
				category: 'strength',
				equipmentCategory: 'bodyweight',
				level: 'beginner',
				defaultRestSeconds: 45,
				isLibrary: true,
				primaryMuscles: ['Abs'],
				secondaryMuscles: []
			},
			{
				id: EX_CURL,
				name: 'Concentration Curl',
				loadType: 'dumbbell_per_hand',
				measure: 'reps',
				unilateral: true,
				category: 'strength',
				equipmentCategory: 'dumbbell',
				level: 'beginner',
				defaultRestSeconds: 60,
				isLibrary: true,
				primaryMuscles: ['Biceps'],
				secondaryMuscles: []
			},
			{
				id: EX_ASSIST,
				name: 'Assisted Pull-Up',
				loadType: 'bodyweight_assisted',
				measure: 'reps',
				unilateral: false,
				category: 'strength',
				equipmentCategory: 'machine_stack',
				level: 'beginner',
				defaultRestSeconds: 90,
				isLibrary: true,
				primaryMuscles: ['Lats'],
				secondaryMuscles: []
			}
		],
		exerciseHistory: {},
		homeSuggestionIds: [EX_PLANK, EX_PUSHUP],
		settings: {
			autoStartRestTimer: 1,
			timerSound: 1,
			timerVibration: 1,
			wakeLockDuringWorkout: 1,
			defaultRestSeconds: 90
		},
		bars: [{ id: 'bar-1', name: 'Olympic Bar', weightG: 20_000 }],
		plates: [{ weightG: 20_000, availableCount: 4 }],
		cachedAt: 1000,
		...overrides
	};
}

const baseSet: SetInputValues = {
	reps: 10,
	durationSeconds: null,
	bouts: null,
	displayWeightG: 0,
	type: 'working',
	rir: 2,
	rpeX10: null,
	notes: null,
	barId: null,
	platesPerSideG: null,
	sides: null
};

const finishDetails = {
	energyAfter: 4,
	difficulty: 3,
	painLevel: 'none' as const,
	bodyWeightG: null,
	satisfaction: 5,
	reflection: 'Solid session.'
};

const meta = (seq: number, id = `act-${seq}`) => ({ actionId: id, seq, queuedAt: 1000 + seq });

describe('offline workout creation and view fallbacks', () => {
	it('starts a gym workout for the next day and supports choosing a specific day on a rest day', () => {
		const pack = makeStarterPack();
		let counter = 0;
		const created = createOfflineGymWorkout(pack, {
			id: 'sess-1',
			startedAt: 5000,
			exerciseIdFactory: () => `se-${++counter}`
		});

		expect(created.planDayId).toBe(DAY_1);
		expect(created.exerciseIds).toEqual({ [PE_PUSHUP]: 'se-1', [PE_CURL]: 'se-2' });
		expect(created.workout.exercises.map((e) => e.name)).toEqual(['Pushups', 'Concentration Curl']);

		const restPack = makeStarterPack({
			nextDayId: null,
			restDay: { id: DAY_2, name: 'Day 2', title: 'Core', weekday: 2, daysAway: 1 }
		});
		expect(() => createOfflineGymWorkout(restPack)).toThrow(/rest day/i);
		expect(createOfflineGymWorkout(restPack, { planDayId: DAY_2 }).planDayId).toBe(DAY_2);
		expect(() => createOfflineGymWorkout(makeStarterPack({ plan: null }))).toThrow(
			/training plan/i
		);
	});

	it('starts a home workout with quick-add suggestions and validates non-empty finish', () => {
		const pack = makeStarterPack();
		const { workout } = createOfflineHomeWorkout(pack, { id: 'home-1', startedAt: 2000 });
		expect(workout.kind).toBe('home');
		expect(workout.homeSuggestionIds).toEqual([EX_PLANK, EX_PUSHUP]);
		expect(() => validateFinishWorkout(workout)).toThrow(/at least one set/i);

		const withPlank = applyAddExercise(workout, { id: 'se-p', exerciseId: EX_PLANK }, pack, 2100);
		expect(withPlank.homeSuggestionIds).toEqual([EX_PUSHUP]);
		const withSet = applyLogSet(
			withPlank,
			{ ...baseSet, id: 's-1', sessionExerciseId: 'se-p', reps: null, durationSeconds: 45 },
			pack.bars,
			2200
		).workout;
		expect(() => validateFinishWorkout(withSet)).not.toThrow();
	});

	it('builds offline train overview and today view fallbacks', () => {
		const pack = makeStarterPack();
		const active = { id: 'sess-1', kind: 'gym', startedAt: 5000 };
		expect(buildOfflineTrainOverview(pack, active)).toMatchObject({
			nextDayId: DAY_1,
			activeWorkout: active,
			overview: {
				plan: { name: 'Month 1' },
				days: [{ id: DAY_1, exerciseCount: 2 }, { id: DAY_2 }]
			}
		});
		expect(buildOfflineTodayView(pack, active)).toMatchObject({
			plan: { name: 'Month 1' },
			nextDay: { id: DAY_1, exerciseCount: 2 },
			activeWorkout: active
		});
	});
});

describe('offline workout reducers', () => {
	it('handles warm-up start/finish/skip and check-in updates', () => {
		const pack = makeStarterPack();
		let workout = createOfflineGymWorkout(pack).workout;
		workout = applyWarmup(workout, 'start', 100);
		expect(workout.warmupStartedAt).toBe(100);
		workout = applyWarmup(workout, 'finish', 200);
		expect(workout.warmupEndedAt).toBe(200);
		expect(() => applyWarmup(workout, 'skip', 300)).toThrow(/already done/i);

		const skipped = applyWarmup(createOfflineGymWorkout(pack).workout, 'skip', 150);
		expect(skipped.warmupStartedAt).toBeNull();
		expect(skipped.warmupEndedAt).toBe(150);

		const updated = applyUpdateSessionDetails(
			workout,
			{ energyBefore: 4, sleepHours: 7.5, soreness: 2, motivation: 5, notes: 'Ready' },
			250
		);
		expect(updated).toMatchObject({ energyBefore: 4, sleepHours: 7.5, notes: 'Ready' });
	});

	it('adds, removes, skips, and unskips exercises cleanly', () => {
		const pack = makeStarterPack();
		let workout = createOfflineGymWorkout(pack).workout;
		const [pushups] = workout.exercises;

		workout = applyAddExercise(workout, { id: 'extra-1', exerciseId: EX_PLANK }, pack, 100);
		expect(workout.exercises.at(-1)).toMatchObject({
			id: 'extra-1',
			name: 'Plank',
			planned: false,
			restSeconds: 45
		});
		expect(() => applyRemoveExercise(workout, pushups.id, pack, 110)).toThrow(/Skip/);
		workout = applyRemoveExercise(workout, 'extra-1', pack, 120);
		expect(workout.exercises.find((e) => e.id === 'extra-1')).toBeUndefined();

		workout = applySkipExercise(
			workout,
			{ sessionExerciseId: pushups.id, skipped: true, reason: 'pain' },
			130
		);
		expect(workout.exercises[0]).toMatchObject({ isSkipped: 1, skipReason: 'pain' });
		workout = applySkipExercise(
			workout,
			{ sessionExerciseId: pushups.id, skipped: false, reason: null },
			140
		);
		expect(workout.exercises[0]).toMatchObject({ isSkipped: 0, skipReason: null });
	});

	it('substitutes exercises in place at 0 sets, restores original, and chains A -> B -> C mid-way', () => {
		const pack = makeStarterPack();
		let workout = createOfflineGymWorkout(pack).workout;
		const [pushups] = workout.exercises;

		// 0-set swap in place and restore.
		let swapped = applySubstituteExercise(
			workout,
			{ sessionExerciseId: pushups.id, exerciseId: EX_INCLINE, reason: 'Sore wrist' },
			pack,
			100
		);
		expect(swapped.resultingExerciseId).toBe(pushups.id);
		expect(swapped.workout.exercises[0]).toMatchObject({
			name: 'Incline Push-Up',
			originalName: 'Pushups',
			substitutionReason: 'Sore wrist'
		});
		swapped = applySubstituteExercise(
			swapped.workout,
			{ sessionExerciseId: pushups.id, exerciseId: EX_PUSHUP, reason: null },
			pack,
			110
		);
		expect(swapped.workout.exercises[0]).toMatchObject({
			name: 'Pushups',
			originalName: null,
			substitutedForExerciseId: null
		});

		// Log 1 set on A (target 3), switch to B -> B has target 2.
		workout = applyLogSet(
			swapped.workout,
			{ ...baseSet, id: 's-1', sessionExerciseId: pushups.id, reps: 8 },
			pack.bars,
			120
		).workout;
		const toB = applySubstituteExercise(
			workout,
			{
				sessionExerciseId: pushups.id,
				exerciseId: EX_INCLINE,
				reason: 'Too hard',
				replacementId: 'se-b'
			},
			pack,
			130
		);
		expect(toB.resultingExerciseId).toBe('se-b');
		expect(toB.workout.exercises.map((e) => e.id)).toEqual([
			pushups.id,
			'se-b',
			workout.exercises[1].id
		]);
		expect(toB.workout.exercises[0].continuedBy).toBe('Incline Push-Up');
		expect(toB.workout.exercises[1].target?.setCount).toBe(2);

		// Log 1 set on B, switch to C -> C has target 1.
		workout = applyLogSet(
			toB.workout,
			{ ...baseSet, id: 's-2', sessionExerciseId: 'se-b', reps: 10 },
			pack.bars,
			140
		).workout;
		const toC = applySubstituteExercise(
			workout,
			{
				sessionExerciseId: 'se-b',
				exerciseId: EX_KNEE,
				reason: 'Drop further',
				replacementId: 'se-c'
			},
			pack,
			150
		);
		expect(toC.workout.exercises.map((e) => e.name)).toEqual([
			'Pushups',
			'Incline Push-Up',
			'Knee Push-Up',
			'Concentration Curl'
		]);
		expect(toC.workout.exercises[2].target?.setCount).toBe(1);
		expect(toC.workout.exercises[1].continuedBy).toBe('Knee Push-Up');
	});

	it('normalizes unilateral sets (picking stronger side), edits, deletes, and refuses non-latest delete', () => {
		const pack = makeStarterPack();
		let workout = createOfflineGymWorkout(pack).workout;
		const curl = workout.exercises[1];

		const logged = applyLogSet(
			workout,
			{
				...baseSet,
				id: 's-uni',
				sessionExerciseId: curl.id,
				reps: 8,
				displayWeightG: 5000,
				barId: 'bar-1',
				platesPerSideG: [5000],
				sides: {
					left: { weightG: 5000, reps: 12, durationSeconds: null },
					right: { weightG: 10_000, reps: 10, durationSeconds: null }
				}
			},
			pack.bars,
			200
		);
		expect(logged.set).toMatchObject({
			displayWeightG: 10_000,
			reps: 10,
			barId: null,
			plateConfigurationJson: null
		});

		workout = applyLogSet(
			logged.workout,
			{ ...baseSet, id: 's-2', sessionExerciseId: curl.id, reps: 12, displayWeightG: 10_000 },
			pack.bars,
			210
		).workout;
		expect(() => applyDeleteLatestSet(workout, 's-uni', 220)).toThrow(/latest set/i);

		workout = applyUpdateSet(
			workout,
			{ ...baseSet, id: 's-2', reps: 15, displayWeightG: 12_000 },
			pack.bars,
			230
		).workout;
		expect(workout.exercises[1].sets[1]).toMatchObject({ reps: 15, displayWeightG: 12_000 });

		const deleted = applyDeleteLatestSet(workout, 's-2', 240);
		expect(deleted.deleted).toMatchObject({ id: 's-2', reps: 15, displayWeightG: 12_000 });
		expect(deleted.workout.exercises[1].sets).toHaveLength(1);
	});
});

describe('inFlightActionId-aware queue coalescing', () => {
	it('cancels unsent log_set on delete, or appends delete_set when log_set is in-flight', () => {
		const loggedSet = {
			...baseSet,
			id: 'set-1',
			sessionExerciseId: 'se-1',
			completedAt: 1000
		};
		let queue: QueuedWorkoutAction[] = coalesceLogSet([], 'sess-1', loggedSet, meta(1, 'a-log'));

		// Unsent log_set edited -> folded into log_set payload.
		queue = coalesceUpdateSet(
			queue,
			'sess-1',
			{ ...baseSet, id: 'set-1', reps: 14 },
			null,
			meta(2, 'a-upd')
		);
		expect(queue).toHaveLength(1);
		expect(queue[0].type === 'log_set' && queue[0].set.reps).toBe(14);
		expect(unsyncedSetIdsForSession(queue, 'sess-1')).toEqual(['set-1']);

		// Unsent log_set deleted -> both vanish.
		expect(coalesceDeleteSet(queue, 'sess-1', 'set-1', null, meta(3, 'a-del'))).toEqual([]);

		// In-flight log_set edited -> appends update_set; deleted -> removes unsent update_set and appends delete_set.
		const afterEditInFlight = coalesceUpdateSet(
			queue,
			'sess-1',
			{ ...baseSet, id: 'set-1', reps: 16 },
			'a-log',
			meta(2, 'a-upd')
		);
		expect(afterEditInFlight.map((a) => a.type)).toEqual(['log_set', 'update_set']);

		const afterDeleteInFlight = coalesceDeleteSet(
			afterEditInFlight,
			'sess-1',
			'set-1',
			'a-log',
			meta(3, 'a-del')
		);
		expect(afterDeleteInFlight.map((a) => a.type)).toEqual(['log_set', 'delete_set']);
	});

	it('cancels unsent add_exercise on remove, or appends remove_exercise when in-flight', () => {
		const queue: QueuedWorkoutAction[] = [
			{
				...meta(1, 'a-add'),
				type: 'add_exercise',
				sessionId: 'sess-1',
				id: 'se-x',
				exerciseId: EX_PLANK
			},
			{
				...meta(2, 'a-skip'),
				type: 'skip_exercise',
				sessionId: 'sess-1',
				sessionExerciseId: 'se-x',
				skipped: true,
				reason: 'time',
				at: 1002
			}
		];
		expect(coalesceRemoveExercise(queue, 'sess-1', 'se-x', null, meta(3))).toEqual([]);

		const withInFlight = coalesceRemoveExercise(queue, 'sess-1', 'se-x', 'a-add', meta(3));
		expect(withInFlight.map((a) => a.type)).toEqual(['add_exercise', 'remove_exercise']);
	});

	it('coalesces consecutive update_session actions and handles offline vs started cancel_workout', () => {
		let queue: QueuedWorkoutAction[] = [
			{
				...meta(1, 'a-start'),
				type: 'start_home',
				sessionId: 'sess-1',
				startedAt: 1000
			}
		];
		queue = coalesceUpdateSession(
			queue,
			'sess-1',
			{ energyBefore: 3, sleepHours: 6, soreness: null, motivation: null, notes: null },
			null,
			meta(nextActionSeq(queue))
		);
		queue = coalesceUpdateSession(
			queue,
			'sess-1',
			{ energyBefore: 5, sleepHours: 8, soreness: 1, motivation: 5, notes: 'Great' },
			null,
			meta(nextActionSeq(queue))
		);
		expect(queue.filter((a) => a.type === 'update_session')).toHaveLength(1);
		expect(queue[1].type === 'update_session' ? queue[1].details.energyBefore : null).toBe(5);

		// Add another session's finish_workout to verify isolation.
		queue = coalesceFinishWorkout(queue, 'sess-0', 900, finishDetails, meta(nextActionSeq(queue)));

		// Cancel unsent offline-started session -> drops everything for sess-1, keeps sess-0.
		const cancelledUnsent = coalesceCancelWorkout(
			queue,
			'sess-1',
			null,
			meta(nextActionSeq(queue))
		);
		expect(cancelledUnsent.map((a) => a.sessionId)).toEqual(['sess-0']);

		// Cancel when start_home is already in-flight -> keeps in-flight start, drops unsent children, appends cancel_workout.
		const cancelledInFlight = coalesceCancelWorkout(
			queue,
			'sess-1',
			'a-start',
			meta(nextActionSeq(queue))
		);
		expect(cancelledInFlight.map((a) => `${a.sessionId}:${a.type}`)).toEqual([
			'sess-1:start_home',
			'sess-0:finish_workout',
			'sess-1:cancel_workout'
		]);
	});
});
