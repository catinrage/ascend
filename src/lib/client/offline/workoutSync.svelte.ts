import { invalidateAll } from '$app/navigation';
import { errorMessage } from '$lib/errors';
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
	type ActiveWorkout,
	type ActiveWorkoutSummary,
	type BarSnapshot,
	type DeletedWorkoutSet,
	type FinishWorkoutInput,
	type QueuedWorkoutAction,
	type SessionReadinessInput,
	type SetInputValues,
	type SkipReason,
	type WorkoutStarterPack
} from '$lib/domain/offline-workout';
import {
	addExerciseToWorkout,
	cancelWorkout,
	editWorkoutSet,
	finishWorkout,
	getActiveWorkoutDetailData,
	getWorkoutStarterPackData,
	logSet as logSetRemote,
	removeExerciseFromWorkout,
	removeLatestWorkoutSet,
	replaceWorkoutExercise,
	saveWorkoutSessionDetails,
	setWarmup,
	startActiveWorkout,
	startHomeWorkoutSession,
	toggleExerciseSkipped
} from '$lib/features/workouts/workouts.remote';
import {
	commitWorkoutMutation,
	loadOfflineWorkoutStorage,
	removeQueuedWorkoutAction,
	saveWorkoutStarterPack,
	type ActiveWorkoutRecord
} from './workoutQueue';

const STARTER_PACK_REFRESH_MS = 30_000;
const JUST_SYNCED_NOTICE_MS = 3500;

let hydrated = $state(false);
let online = $state(true);
let syncing = $state(false);
let activeWorkout = $state.raw<ActiveWorkout | null>(null);
let startedOffline = $state(false);
let queuedActions = $state.raw<QueuedWorkoutAction[]>([]);
let starterPack = $state.raw<WorkoutStarterPack | null>(null);
let lastSyncError = $state('');
let justSyncedNotice = $state('');
let offlineFinishedNotice = $state(false);
let hadOfflineBacklog = false;

let hydratePromise: Promise<void> | null = null;
let storageLock: Promise<void> = Promise.resolve();
let syncPromise: Promise<number> | null = null;
let inFlightActionId: string | null = null;
let starterPackPromise: Promise<WorkoutStarterPack | null> | null = null;
let lastStarterPackFetchAt = 0;
let lastReconciledJson = '';
let noticeTimer: ReturnType<typeof setTimeout> | null = null;
let mountedCount = 0;
let cleanupListeners: (() => void) | null = null;

const isLocalDb = typeof __ASCEND_LOCAL_DB__ !== 'undefined' && __ASCEND_LOCAL_DB__;

function isBrowserOnline() {
	if (isLocalDb) return true;
	return typeof navigator === 'undefined' ? true : navigator.onLine;
}

/**
 * Classifies errors where the server could not be reached vs deliberate 4xx validation or
 * domain errors returned by the server.
 */
export function isUnreachableError(error: unknown): boolean {
	if (!isBrowserOnline()) return true;
	if (error && typeof error === 'object') {
		if ('status' in error && typeof (error as { status?: unknown }).status === 'number') {
			const status = (error as { status: number }).status;
			if (status >= 400 && status < 500) return false;
			if (status === 502 || status === 503 || status === 504) return true;
			return false;
		}
		if (
			'body' in error &&
			(error as { body?: { userFacing?: unknown } }).body?.userFacing === true
		) {
			return false;
		}
	}
	return error instanceof TypeError || !(error instanceof Error);
}

function withStorageLock<T>(work: () => Promise<T>): Promise<T> {
	const run = storageLock.then(work, work);
	storageLock = run.then(
		() => undefined,
		() => undefined
	);
	return run;
}

function toRecord(
	workout: ActiveWorkout | null,
	offlineFlag: boolean,
	dirty: boolean
): ActiveWorkoutRecord | null {
	if (!workout) return null;
	return {
		id: 'active',
		workout,
		startedOffline: offlineFlag,
		dirty,
		savedAt: Date.now()
	};
}

function createMeta(queue: QueuedWorkoutAction[], at = Date.now()) {
	return {
		actionId: crypto.randomUUID(),
		seq: nextActionSeq(queue),
		queuedAt: at
	};
}

function setSyncedNotice(text: string) {
	justSyncedNotice = text;
	if (noticeTimer) clearTimeout(noticeTimer);
	noticeTimer = setTimeout(() => {
		justSyncedNotice = '';
		noticeTimer = null;
	}, JUST_SYNCED_NOTICE_MS);
}

function replayAction(action: QueuedWorkoutAction): Promise<unknown> {
	switch (action.type) {
		case 'start_gym':
			return startActiveWorkout({
				id: action.sessionId,
				planDayId: action.planDayId,
				startedAt: action.startedAt,
				exerciseIds: action.exerciseIds
			});
		case 'start_home':
			return startHomeWorkoutSession({
				id: action.sessionId,
				startedAt: action.startedAt
			});
		case 'warmup':
			return setWarmup({
				sessionId: action.sessionId,
				action: action.action,
				at: action.at
			});
		case 'add_exercise':
			return addExerciseToWorkout({
				id: action.id,
				sessionId: action.sessionId,
				exerciseId: action.exerciseId
			});
		case 'remove_exercise':
			return removeExerciseFromWorkout({
				sessionId: action.sessionId,
				sessionExerciseId: action.sessionExerciseId
			});
		case 'skip_exercise':
			return toggleExerciseSkipped({
				sessionId: action.sessionId,
				sessionExerciseId: action.sessionExerciseId,
				skipped: action.skipped,
				reason: action.reason,
				at: action.at
			});
		case 'substitute_exercise':
			return replaceWorkoutExercise({
				sessionId: action.sessionId,
				sessionExerciseId: action.sessionExerciseId,
				exerciseId: action.exerciseId,
				reason: action.reason,
				replacementId: action.replacementId,
				at: action.at
			});
		case 'log_set':
			return logSetRemote({
				...action.set,
				sessionId: action.sessionId
			});
		case 'update_set':
			return editWorkoutSet({
				...action.set,
				sessionId: action.sessionId
			});
		case 'delete_set':
			return removeLatestWorkoutSet({
				id: action.setId,
				sessionId: action.sessionId,
				allowMissing: true
			});
		case 'update_session':
			return saveWorkoutSessionDetails({
				sessionId: action.sessionId,
				...action.details
			});
		case 'finish_workout':
			return finishWorkout({
				sessionId: action.sessionId,
				endedAt: action.endedAt,
				...action.details
			});
		case 'cancel_workout':
			return cancelWorkout({
				sessionId: action.sessionId
			});
	}
}

export async function ensureOfflineWorkoutHydrated(): Promise<void> {
	if (hydrated) return;
	if (!hydratePromise) {
		hydratePromise = withStorageLock(async () => {
			if (hydrated) return;
			online = isBrowserOnline();
			const loaded = await loadOfflineWorkoutStorage();
			activeWorkout = loaded.activeRecord?.workout ?? null;
			startedOffline = loaded.activeRecord?.startedOffline ?? false;
			queuedActions = loaded.actions;
			hadOfflineBacklog = loaded.actions.length > 0;
			starterPack = loaded.starterPack;
			offlineFinishedNotice = loaded.actions.some((action) => action.type === 'finish_workout');
			hydrated = true;
		}).finally(() => {
			hydratePromise = null;
		});
	}
	return hydratePromise;
}

export async function refreshWorkoutStarterPack(force = false): Promise<WorkoutStarterPack | null> {
	if (isLocalDb) return null;
	await ensureOfflineWorkoutHydrated();
	if (!isBrowserOnline()) return starterPack;
	if (!force && starterPack && Date.now() - lastStarterPackFetchAt < STARTER_PACK_REFRESH_MS) {
		return starterPack;
	}
	if (starterPackPromise) return starterPackPromise;
	starterPackPromise = Promise.resolve()
		.then(async () => {
			const query = getWorkoutStarterPackData();
			if (force && typeof query.refresh === 'function') {
				await query.refresh();
			}
			return await query;
		})
		.then(async (pack) => {
			lastStarterPackFetchAt = Date.now();
			const normalized = pack as WorkoutStarterPack;
			await saveWorkoutStarterPack(normalized);
			starterPack = normalized;
			return normalized;
		})
		.catch(() => starterPack)
		.finally(() => {
			starterPackPromise = null;
		});
	return starterPackPromise;
}

/**
 * Keeps the cached active workout mirror in step with the server when no local changes are
 * queued or syncing. Safe to call from a Svelte `$effect`.
 */
export function reconcileWithServer(serverWorkout: ActiveWorkout | null) {
	if (!hydrated || syncing || queuedActions.length > 0) return;
	const serialized = serverWorkout ? `${serverWorkout.id}:${serverWorkout.updatedAt}` : 'none';
	if (serialized === lastReconciledJson) return;
	lastReconciledJson = serialized;
	void withStorageLock(async () => {
		if (syncing || queuedActions.length > 0) return;
		activeWorkout = serverWorkout;
		startedOffline = false;
		await commitWorkoutMutation({
			activeRecord: toRecord(serverWorkout, false, false)
		});
	});
}

async function applyLocalMutation<T>(
	currentWorkout: ActiveWorkout,
	mutator: (
		workout: ActiveWorkout,
		queue: QueuedWorkoutAction[],
		flightId: string | null,
		offlineFlag: boolean
	) => {
		workout: ActiveWorkout | null;
		queue: QueuedWorkoutAction[];
		offlineFlag?: boolean;
		result: T;
	}
): Promise<T> {
	await ensureOfflineWorkoutHydrated();
	const result = await withStorageLock(async () => {
		const baseWorkout =
			activeWorkout && activeWorkout.id === currentWorkout.id ? activeWorkout : currentWorkout;
		const next = mutator(baseWorkout, queuedActions, inFlightActionId, startedOffline);
		const nextOfflineFlag = next.workout ? (next.offlineFlag ?? startedOffline) : false;
		const nextDirty = next.workout
			? next.queue.some((a) => a.sessionId === next.workout?.id)
			: false;
		await commitWorkoutMutation({
			activeRecord: toRecord(next.workout, nextOfflineFlag, nextDirty),
			actions: next.queue
		});
		activeWorkout = next.workout;
		startedOffline = nextOfflineFlag;
		queuedActions = next.queue;
		if (!isBrowserOnline()) hadOfflineBacklog = true;
		lastReconciledJson = '';
		if (next.queue.some((action) => action.type === 'finish_workout')) {
			offlineFinishedNotice = true;
		}
		return next.result;
	});
	void syncWorkoutQueue();
	return result;
}

export async function syncWorkoutQueue(): Promise<number> {
	await ensureOfflineWorkoutHydrated();
	if (syncPromise) return syncPromise;
	if (!isBrowserOnline() || queuedActions.length === 0) return 0;

	syncing = true;
	syncPromise = (async () => {
		let syncedCount = 0;
		try {
			while (isBrowserOnline()) {
				const head = await withStorageLock(async () => {
					const first = queuedActions[0] ?? null;
					inFlightActionId = first?.actionId ?? null;
					return first;
				});
				if (!head) break;
				try {
					await replayAction(head);
				} catch (error) {
					await withStorageLock(async () => {
						inFlightActionId = null;
					});
					hadOfflineBacklog = true;
					lastSyncError = errorMessage(error, 'Offline changes are saved and will retry.');
					break;
				}
				await withStorageLock(async () => {
					await removeQueuedWorkoutAction(head.actionId);
					queuedActions = queuedActions.filter((action) => action.actionId !== head.actionId);
					inFlightActionId = null;
					if (head.type === 'start_gym' || head.type === 'start_home') {
						if (activeWorkout?.id === head.sessionId) startedOffline = false;
					}
					if (!queuedActions.some((action) => action.type === 'finish_workout')) {
						offlineFinishedNotice = false;
					}
				});
				syncedCount += 1;
			}
			if (syncedCount > 0) {
				lastSyncError = '';
				lastReconciledJson = '';
				if (queuedActions.length === 0) {
					if (!isLocalDb && hadOfflineBacklog) {
						setSyncedNotice(
							`${syncedCount} offline ${syncedCount === 1 ? 'change' : 'changes'} synced.`
						);
					}
					hadOfflineBacklog = false;
				}
				await invalidateAll().catch(() => undefined);
				void refreshWorkoutStarterPack(true);
			}
			return syncedCount;
		} finally {
			inFlightActionId = null;
			syncing = false;
			syncPromise = null;
		}
	})();
	return syncPromise;
}

async function startGymWorkout(planDayId?: string): Promise<ActiveWorkout | null> {
	await ensureOfflineWorkoutHydrated();
	if (isBrowserOnline() && queuedActions.length > 0) {
		await syncWorkoutQueue();
	}
	if (isBrowserOnline() && queuedActions.length === 0) {
		let startedOnServer = false;
		try {
			await startActiveWorkout(planDayId ? { planDayId } : {});
			startedOnServer = true;
		} catch (error) {
			if (!isUnreachableError(error)) throw error;
		}
		if (startedOnServer) {
			try {
				const query = getActiveWorkoutDetailData();
				if (typeof query.refresh === 'function') await query.refresh();
				const detail = (await query) as ActiveWorkout | null;
				if (detail) {
					await withStorageLock(async () => {
						activeWorkout = detail;
						startedOffline = false;
						lastReconciledJson = `${detail.id}:${detail.updatedAt}`;
						await commitWorkoutMutation({ activeRecord: toRecord(detail, false, false) });
					});
					return detail;
				}
			} catch {
				return null;
			}
			return null;
		}
	}
	const created = createOfflineGymWorkout(starterPack, { planDayId });
	await withStorageLock(async () => {
		const meta = createMeta(queuedActions, created.startedAt);
		const nextQueue: QueuedWorkoutAction[] = [
			...queuedActions,
			{
				...meta,
				type: 'start_gym',
				sessionId: created.workout.id,
				planDayId: created.planDayId,
				startedAt: created.startedAt,
				exerciseIds: created.exerciseIds
			}
		];
		await commitWorkoutMutation({
			activeRecord: toRecord(created.workout, true, true),
			actions: nextQueue
		});
		activeWorkout = created.workout;
		startedOffline = true;
		queuedActions = nextQueue;
		if (!isBrowserOnline()) hadOfflineBacklog = true;
		lastReconciledJson = '';
	});
	void syncWorkoutQueue();
	return created.workout;
}

async function startHomeWorkout(): Promise<ActiveWorkout | null> {
	await ensureOfflineWorkoutHydrated();
	if (isBrowserOnline() && queuedActions.length > 0) {
		await syncWorkoutQueue();
	}
	if (isBrowserOnline() && queuedActions.length === 0) {
		let startedOnServer = false;
		try {
			await startHomeWorkoutSession({});
			startedOnServer = true;
		} catch (error) {
			if (!isUnreachableError(error)) throw error;
		}
		if (startedOnServer) {
			try {
				const query = getActiveWorkoutDetailData();
				if (typeof query.refresh === 'function') await query.refresh();
				const detail = (await query) as ActiveWorkout | null;
				if (detail) {
					await withStorageLock(async () => {
						activeWorkout = detail;
						startedOffline = false;
						lastReconciledJson = `${detail.id}:${detail.updatedAt}`;
						await commitWorkoutMutation({ activeRecord: toRecord(detail, false, false) });
					});
					return detail;
				}
			} catch {
				return null;
			}
			return null;
		}
	}
	const created = createOfflineHomeWorkout(starterPack);
	await withStorageLock(async () => {
		const meta = createMeta(queuedActions, created.startedAt);
		const nextQueue: QueuedWorkoutAction[] = [
			...queuedActions,
			{
				...meta,
				type: 'start_home',
				sessionId: created.workout.id,
				startedAt: created.startedAt
			}
		];
		await commitWorkoutMutation({
			activeRecord: toRecord(created.workout, true, true),
			actions: nextQueue
		});
		activeWorkout = created.workout;
		startedOffline = true;
		queuedActions = nextQueue;
		if (!isBrowserOnline()) hadOfflineBacklog = true;
		lastReconciledJson = '';
	});
	void syncWorkoutQueue();
	return created.workout;
}

function warmup(workout: ActiveWorkout, action: 'start' | 'finish' | 'skip') {
	const at = Date.now();
	return applyLocalMutation(workout, (current, queue) => {
		const nextWorkout = applyWarmup(current, action, at);
		const nextQueue: QueuedWorkoutAction[] = [
			...queue,
			{ ...createMeta(queue, at), type: 'warmup', sessionId: current.id, action, at }
		];
		return { workout: nextWorkout, queue: nextQueue, result: nextWorkout };
	});
}

function addExercise(workout: ActiveWorkout, exerciseId: string) {
	const id = crypto.randomUUID();
	const at = Date.now();
	return applyLocalMutation(workout, (current, queue) => {
		const nextWorkout = applyAddExercise(current, { id, exerciseId }, starterPack, at);
		const nextQueue: QueuedWorkoutAction[] = [
			...queue,
			{ ...createMeta(queue, at), type: 'add_exercise', sessionId: current.id, id, exerciseId }
		];
		return { workout: nextWorkout, queue: nextQueue, result: id };
	});
}

function removeExercise(workout: ActiveWorkout, sessionExerciseId: string) {
	const at = Date.now();
	return applyLocalMutation(workout, (current, queue, flightId) => {
		const nextWorkout = applyRemoveExercise(current, sessionExerciseId, starterPack, at);
		const nextQueue = coalesceRemoveExercise(
			queue,
			current.id,
			sessionExerciseId,
			flightId,
			createMeta(queue, at)
		);
		return { workout: nextWorkout, queue: nextQueue, result: undefined };
	});
}

function toggleSkip(
	workout: ActiveWorkout,
	sessionExerciseId: string,
	skipped: boolean,
	reason: SkipReason | null
) {
	const at = Date.now();
	return applyLocalMutation(workout, (current, queue) => {
		const nextWorkout = applySkipExercise(current, { sessionExerciseId, skipped, reason }, at);
		const nextQueue: QueuedWorkoutAction[] = [
			...queue,
			{
				...createMeta(queue, at),
				type: 'skip_exercise',
				sessionId: current.id,
				sessionExerciseId,
				skipped,
				reason,
				at
			}
		];
		return { workout: nextWorkout, queue: nextQueue, result: nextWorkout };
	});
}

function substituteExercise(
	workout: ActiveWorkout,
	sessionExerciseId: string,
	exerciseId: string,
	reason: string | null
) {
	const at = Date.now();
	return applyLocalMutation(workout, (current, queue) => {
		const outcome = applySubstituteExercise(
			current,
			{ sessionExerciseId, exerciseId, reason },
			starterPack,
			at
		);
		const nextQueue: QueuedWorkoutAction[] = [
			...queue,
			{
				...createMeta(queue, at),
				type: 'substitute_exercise',
				sessionId: current.id,
				sessionExerciseId,
				exerciseId,
				reason,
				replacementId: outcome.replacementId,
				at
			}
		];
		return {
			workout: outcome.workout,
			queue: nextQueue,
			result: { id: outcome.resultingExerciseId }
		};
	});
}

function logSet(
	workout: ActiveWorkout,
	input: SetInputValues & { sessionExerciseId: string },
	bars: BarSnapshot[]
) {
	const id = crypto.randomUUID();
	const at = Date.now();
	return applyLocalMutation(workout, (current, queue) => {
		const outcome = applyLogSet(current, { id, ...input }, bars, at);
		const nextQueue = coalesceLogSet(queue, current.id, outcome.queuedSet, createMeta(queue, at));
		return {
			workout: outcome.workout,
			queue: nextQueue,
			result: { id, set: outcome.set, workout: outcome.workout }
		};
	});
}

function updateSet(
	workout: ActiveWorkout,
	input: SetInputValues & { id: string },
	bars: BarSnapshot[]
) {
	const at = Date.now();
	return applyLocalMutation(workout, (current, queue, flightId) => {
		const outcome = applyUpdateSet(current, input, bars, at);
		const nextQueue = coalesceUpdateSet(
			queue,
			current.id,
			outcome.queuedSet,
			flightId,
			createMeta(queue, at)
		);
		return { workout: outcome.workout, queue: nextQueue, result: outcome.workout };
	});
}

function deleteSet(workout: ActiveWorkout, setId: string): Promise<DeletedWorkoutSet> {
	const at = Date.now();
	return applyLocalMutation(workout, (current, queue, flightId) => {
		const outcome = applyDeleteLatestSet(current, setId, at);
		const nextQueue = coalesceDeleteSet(queue, current.id, setId, flightId, createMeta(queue, at));
		return { workout: outcome.workout, queue: nextQueue, result: outcome.deleted };
	});
}

function restoreDeletedSet(
	workout: ActiveWorkout,
	deleted: DeletedWorkoutSet,
	bars: BarSnapshot[]
) {
	return logSet(
		workout,
		{
			sessionExerciseId: deleted.sessionExerciseId,
			reps: deleted.reps,
			durationSeconds: deleted.durationSeconds,
			bouts: deleted.bouts,
			displayWeightG: deleted.displayWeightG,
			type: deleted.type,
			rir: deleted.rir,
			rpeX10: deleted.rpeX10,
			notes: deleted.notes,
			barId: deleted.barId,
			platesPerSideG: deleted.platesPerSideG,
			sides: deleted.sides
		},
		bars
	);
}

function saveSessionDetails(workout: ActiveWorkout, details: SessionReadinessInput) {
	const at = Date.now();
	return applyLocalMutation(workout, (current, queue, flightId) => {
		const nextWorkout = applyUpdateSessionDetails(current, details, at);
		const nextQueue = coalesceUpdateSession(
			queue,
			current.id,
			details,
			flightId,
			createMeta(queue, at)
		);
		return { workout: nextWorkout, queue: nextQueue, result: nextWorkout };
	});
}

async function finish(
	workout: ActiveWorkout,
	details: FinishWorkoutInput
): Promise<{ mode: 'synced'; id: string } | { mode: 'queued'; id: string }> {
	await ensureOfflineWorkoutHydrated();
	validateFinishWorkout(workout);
	const endedAt = Date.now();
	const sessionId = workout.id;

	if (isBrowserOnline() && queuedActions.some((action) => action.sessionId === sessionId)) {
		await syncWorkoutQueue();
	}

	const hasQueuedForSession = queuedActions.some((action) => action.sessionId === sessionId);
	if (isBrowserOnline() && !hasQueuedForSession) {
		try {
			const completed = await finishWorkout({
				sessionId,
				endedAt,
				...details
			});
			await withStorageLock(async () => {
				activeWorkout = null;
				startedOffline = false;
				lastReconciledJson = 'none';
				await commitWorkoutMutation({ activeRecord: null });
			});
			void refreshWorkoutStarterPack(true);
			return { mode: 'synced', id: completed.id };
		} catch (error) {
			if (!isUnreachableError(error)) throw error;
		}
	}

	await applyLocalMutation(workout, (current, queue) => ({
		workout: null,
		queue: coalesceFinishWorkout(queue, current.id, endedAt, details, createMeta(queue, endedAt)),
		offlineFlag: false,
		result: undefined
	}));
	return { mode: 'queued', id: sessionId };
}

async function cancel(workout: ActiveWorkout): Promise<void> {
	await ensureOfflineWorkoutHydrated();
	await withStorageLock(async () => {
		const nextQueue = coalesceCancelWorkout(
			queuedActions,
			workout.id,
			inFlightActionId,
			createMeta(queuedActions, Date.now())
		);
		await commitWorkoutMutation({
			activeRecord: null,
			actions: nextQueue
		});
		activeWorkout = null;
		startedOffline = false;
		queuedActions = nextQueue;
		if (!isBrowserOnline()) hadOfflineBacklog = true;
		lastReconciledJson = 'none';
		if (!nextQueue.some((action) => action.type === 'finish_workout')) {
			offlineFinishedNotice = false;
		}
	});
	if (isBrowserOnline() && queuedActions.length > 0) {
		await syncWorkoutQueue();
	}
}

export function mountOfflineWorkoutSync(): () => void {
	mountedCount += 1;
	void ensureOfflineWorkoutHydrated().then(() => {
		void syncWorkoutQueue();
		void refreshWorkoutStarterPack();
	});
	if (!cleanupListeners && typeof window !== 'undefined') {
		const updateOnline = () => {
			online = isBrowserOnline();
			if (online) {
				void syncWorkoutQueue();
				void refreshWorkoutStarterPack();
			}
		};
		const handleFocus = () => {
			if (isBrowserOnline()) {
				void syncWorkoutQueue();
			}
		};
		const handleVisibility = () => {
			if (document.visibilityState === 'visible' && isBrowserOnline()) {
				void syncWorkoutQueue();
			}
		};
		window.addEventListener('online', updateOnline);
		window.addEventListener('offline', updateOnline);
		window.addEventListener('focus', handleFocus);
		document.addEventListener('visibilitychange', handleVisibility);
		cleanupListeners = () => {
			window.removeEventListener('online', updateOnline);
			window.removeEventListener('offline', updateOnline);
			window.removeEventListener('focus', handleFocus);
			document.removeEventListener('visibilitychange', handleVisibility);
			cleanupListeners = null;
		};
	}
	return () => {
		mountedCount = Math.max(0, mountedCount - 1);
		if (mountedCount === 0 && cleanupListeners) {
			cleanupListeners();
		}
	};
}

export const offlineWorkout = {
	get hydrated() {
		return hydrated;
	},
	get online() {
		return online;
	},
	get syncing() {
		return syncing;
	},
	get activeWorkout() {
		return activeWorkout;
	},
	get startedOffline() {
		return startedOffline;
	},
	get queuedActions() {
		return queuedActions;
	},
	get starterPack() {
		return starterPack;
	},
	get lastSyncError() {
		return lastSyncError;
	},
	get justSyncedNotice() {
		return justSyncedNotice;
	},
	get offlineFinishedNotice() {
		return offlineFinishedNotice;
	},
	get pendingCount() {
		return queuedActions.length;
	},
	get pendingFinishCount() {
		return queuedActions.filter((action) => action.type === 'finish_workout').length;
	},
	pendingCountFor(sessionId: string) {
		return queuedActions.filter((action) => action.sessionId === sessionId).length;
	},
	pendingSetIdsFor(sessionId: string) {
		return unsyncedSetIdsForSession(queuedActions, sessionId);
	},
	hasPendingActionsFor(sessionId: string) {
		return queuedActions.some((action) => action.sessionId === sessionId);
	},
	hasPendingTerminalFor(sessionId: string) {
		return queuedActions.some(
			(action) =>
				action.sessionId === sessionId &&
				(action.type === 'finish_workout' || action.type === 'cancel_workout')
		);
	},
	resolveActiveSummary(
		serverActive: ActiveWorkoutSummary | null,
		serverReachable: boolean
	): ActiveWorkoutSummary | null {
		if (!hydrated) return serverActive;
		if (activeWorkout && (!serverReachable || syncing || queuedActions.length > 0)) {
			return {
				id: activeWorkout.id,
				kind: activeWorkout.kind,
				startedAt: activeWorkout.startedAt
			};
		}
		if (!serverReachable) {
			return activeWorkout
				? {
						id: activeWorkout.id,
						kind: activeWorkout.kind,
						startedAt: activeWorkout.startedAt
					}
				: null;
		}
		if (
			serverActive &&
			queuedActions.some(
				(action) =>
					action.sessionId === serverActive.id &&
					(action.type === 'finish_workout' || action.type === 'cancel_workout')
			)
		) {
			return null;
		}
		return serverActive;
	},
	ensureHydrated: ensureOfflineWorkoutHydrated,
	reconcileWithServer,
	refreshStarterPack: refreshWorkoutStarterPack,
	syncQueue: syncWorkoutQueue,
	startGymWorkout,
	startHomeWorkout,
	warmup,
	addExercise,
	removeExercise,
	toggleSkip,
	substituteExercise,
	logSet,
	updateSet,
	deleteSet,
	restoreDeletedSet,
	saveSessionDetails,
	finish,
	cancel
};
