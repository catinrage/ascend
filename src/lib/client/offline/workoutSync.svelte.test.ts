import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActiveWorkout } from '$lib/domain/offline-workout';
import { emptyBests } from '$lib/domain/records';

vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {})
}));

const remoteMocks = vi.hoisted(() => ({
	startActiveWorkout: vi.fn(async () => ({})),
	startHomeWorkoutSession: vi.fn(async () => ({})),
	getActiveWorkoutDetailData: vi.fn(async () => null),
	getWorkoutStarterPackData: vi.fn(async () => ({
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
	})),
	setWarmup: vi.fn(async () => ({})),
	addExerciseToWorkout: vi.fn(async () => ({})),
	removeExerciseFromWorkout: vi.fn(async () => ({})),
	toggleExerciseSkipped: vi.fn(async () => ({})),
	replaceWorkoutExercise: vi.fn(async () => ({})),
	logSet: vi.fn(async () => ({})),
	editWorkoutSet: vi.fn(async () => ({})),
	removeLatestWorkoutSet: vi.fn(async () => null),
	saveWorkoutSessionDetails: vi.fn(async () => ({})),
	finishWorkout: vi.fn(async () => ({})),
	cancelWorkout: vi.fn(async () => ({}))
}));

vi.mock('$lib/features/workouts/workouts.remote', () => remoteMocks);

import { offlineWorkout } from './workoutSync.svelte';

function createStrictIndexedDbMock() {
	const stores = new Map<string, Map<string, unknown>>();
	const keyPaths = new Map<string, string>();
	let putCalls = 0;

	const getStoreMap = (name: string) => {
		let map = stores.get(name);
		if (!map) {
			map = new Map();
			stores.set(name, map);
		}
		return map;
	};

	const makeRequest = <T>(executor: () => T) => {
		const req: {
			result: T | undefined;
			error: unknown;
			onsuccess: ((event: Event) => void) | null;
			onerror: ((event: Event) => void) | null;
		} = {
			result: undefined,
			error: null,
			onsuccess: null,
			onerror: null
		};
		queueMicrotask(() => {
			try {
				req.result = executor();
				req.onsuccess?.(new Event('success'));
			} catch (error) {
				req.error = error;
				req.onerror?.(new Event('error'));
			}
		});
		return req as unknown as IDBRequest<T>;
	};

	const fakeIndexedDb = {
		open() {
			const req: {
				result: unknown;
				error: unknown;
				onupgradeneeded: ((event: Event) => void) | null;
				onsuccess: ((event: Event) => void) | null;
				onerror: ((event: Event) => void) | null;
			} = {
				result: null,
				error: null,
				onupgradeneeded: null,
				onsuccess: null,
				onerror: null
			};

			const db = {
				objectStoreNames: {
					contains: (name: string) => stores.has(name)
				},
				createObjectStore: (name: string, options?: IDBObjectStoreParameters) => {
					getStoreMap(name);
					if (typeof options?.keyPath === 'string') {
						keyPaths.set(name, options.keyPath);
					}
				},
				close: () => {},
				transaction: () => {
					let pending = 0;
					let scheduled = false;
					let aborted = false;
					const tx: {
						error: unknown;
						oncomplete: ((event: Event) => void) | null;
						onerror: ((event: Event) => void) | null;
						onabort: ((event: Event) => void) | null;
						abort: () => void;
						objectStore: (name: string) => Record<string, unknown>;
					} = {
						error: null,
						oncomplete: null,
						onerror: null,
						onabort: null,
						abort: () => {
							aborted = true;
							tx.onabort?.(new Event('abort'));
						},
						objectStore: (name: string) => {
							const map = getStoreMap(name);
							const keyPath = keyPaths.get(name) ?? 'id';
							const scheduleFinish = () => {
								if (scheduled || aborted) return;
								scheduled = true;
								queueMicrotask(() => {
									if (!aborted && pending === 0) {
										tx.oncomplete?.(new Event('complete'));
									}
								});
							};
							const track = <T>(fn: () => T) => {
								pending += 1;
								const r = makeRequest(() => {
									try {
										return fn();
									} finally {
										pending -= 1;
										if (pending === 0) {
											queueMicrotask(() => {
												if (!aborted) tx.oncomplete?.(new Event('complete'));
											});
										}
									}
								});
								return r;
							};
							return {
								get: (key: string) =>
									track(() => {
										const value = map.get(key);
										return value === undefined ? undefined : structuredClone(value);
									}),
								getAll: () => track(() => [...map.values()].map((item) => structuredClone(item))),
								put: (value: Record<string, unknown>) => {
									// Throws DataCloneError synchronously on Svelte 5 Proxy objects, matching WebView IDB.
									const cloned = structuredClone(value) as Record<string, unknown>;
									putCalls += 1;
									const key = String(cloned[keyPath]);
									return track(() => {
										map.set(key, cloned);
										return key;
									});
								},
								delete: (key: string) =>
									track(() => {
										map.delete(key);
										scheduleFinish();
										return undefined;
									}),
								clear: () =>
									track(() => {
										map.clear();
										scheduleFinish();
										return undefined;
									})
							};
						}
					};
					return tx;
				}
			};

			queueMicrotask(() => {
				req.result = db;
				req.onupgradeneeded?.(new Event('upgradeneeded'));
				req.onsuccess?.(new Event('success'));
			});
			return req;
		},
		deleteDatabase() {
			stores.clear();
			const req: {
				onsuccess: ((event: Event) => void) | null;
				onblocked: ((event: Event) => void) | null;
				onerror: ((event: Event) => void) | null;
			} = {
				onsuccess: null,
				onblocked: null,
				onerror: null
			};
			queueMicrotask(() => req.onsuccess?.(new Event('success')));
			return req;
		}
	};

	return {
		mock: fakeIndexedDb as unknown as IDBFactory,
		getPutCalls: () => putCalls
	};
}

function sampleWorkout(id = 'sess-proxy'): ActiveWorkout {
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
		warmupEndedAt: null,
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

describe('workoutSync client-mode Proxy cloning regression', () => {
	const originalIndexedDb = globalThis.indexedDB;
	let putCounter: () => number;

	beforeEach(() => {
		vi.clearAllMocks();
		const strict = createStrictIndexedDbMock();
		putCounter = strict.getPutCalls;
		Object.defineProperty(globalThis, 'indexedDB', {
			configurable: true,
			value: strict.mock
		});
	});

	afterEach(() => {
		Object.defineProperty(globalThis, 'indexedDB', {
			configurable: true,
			value: originalIndexedDb
		});
	});

	it('persists Svelte 5 $state-wrapped workouts without throwing DataCloneError', async () => {
		await offlineWorkout.ensureHydrated();
		const reactiveWorkout = $state(sampleWorkout('sess-proxy-1'));

		offlineWorkout.reconcileWithServer(reactiveWorkout);
		const warmed = await offlineWorkout.warmup(reactiveWorkout, 'start');
		expect(warmed.warmupStartedAt).not.toBeNull();

		const finishedWarmup = await offlineWorkout.warmup(warmed, 'finish');
		expect(finishedWarmup.warmupEndedAt).not.toBeNull();

		const logged = await offlineWorkout.logSet(
			finishedWarmup,
			{
				sessionExerciseId: 'se-1',
				reps: 10,
				durationSeconds: null,
				bouts: null,
				displayWeightG: 40_000,
				type: 'working',
				loadType: 'barbell',
				rir: 2,
				rpeX10: null,
				notes: null,
				barId: null,
				platesPerSideG: null,
				sides: {
					left: { weightG: 20_000, reps: 10, durationSeconds: null },
					right: { weightG: 20_000, reps: 10, durationSeconds: null }
				}
			},
			[]
		);
		expect(logged.set.id).toBeTruthy();

		const deleted = await offlineWorkout.deleteSet(logged.workout, logged.id);
		const restored = await offlineWorkout.restoreDeletedSet(
			offlineWorkout.activeWorkout ?? logged.workout,
			deleted,
			[]
		);
		expect(restored.set.id).toBeTruthy();
		expect(putCounter()).toBeGreaterThan(0);
	});
});
