import { plainClone } from '$lib/domain/clone';
import {
	normalizeLoggedSet,
	type ActiveWorkout,
	type ActiveWorkoutSet,
	type QueuedWorkoutAction,
	type WorkoutStarterPack
} from '$lib/domain/offline-workout';
import type { SetSides } from '$lib/domain/sides';

export type QueuedWorkoutSet = {
	id: string;
	sessionId: string;
	sessionExerciseId: string;
	reps: number | null;
	/** Missing on sets queued before timed exercises existed. */
	durationSeconds?: number | null;
	bouts?: number[] | null;
	displayWeightG: number;
	type: 'warmup' | 'working' | 'backoff' | 'drop' | 'failure' | 'amrap' | 'technique' | 'other';
	rir: number | null;
	rpeX10: number | null;
	notes: string | null;
	barId: string | null;
	platesPerSideG: number[] | null;
	/** Missing on sets queued before one-sided sets existed. */
	sides?: SetSides | null;
	queuedAt: number;
};

export type ActiveWorkoutRecord = {
	id: 'active';
	workout: ActiveWorkout;
	startedOffline: boolean;
	dirty: boolean;
	savedAt: number;
};

type StarterPackRecord = {
	id: 'current';
	pack: WorkoutStarterPack;
	savedAt: number;
};

const databaseName = 'ascend-offline';
const databaseVersion = 3;
const pendingSetStoreName = 'pending-workout-sets';
const activeWorkoutStoreName = 'active-workout';
const actionStoreName = 'workout-actions';
const starterPackStoreName = 'workout-starter-pack';

const hasIndexedDb = () => typeof indexedDB !== 'undefined';

// Fallback store used during SSR or test environments without IndexedDB.
const memoryPendingSets = new Map<string, QueuedWorkoutSet>();
let memoryActiveRecord: ActiveWorkoutRecord | null = null;
let memoryActions = new Map<string, QueuedWorkoutAction>();
let memoryStarterPack: StarterPackRecord | null = null;

function openDatabase(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(databaseName, databaseVersion);
		request.onupgradeneeded = () => {
			const database = request.result;
			if (!database.objectStoreNames.contains(pendingSetStoreName)) {
				database.createObjectStore(pendingSetStoreName, { keyPath: 'id' });
			}
			if (!database.objectStoreNames.contains(activeWorkoutStoreName)) {
				database.createObjectStore(activeWorkoutStoreName, { keyPath: 'id' });
			}
			if (!database.objectStoreNames.contains(actionStoreName)) {
				database.createObjectStore(actionStoreName, { keyPath: 'actionId' });
			}
			if (!database.objectStoreNames.contains(starterPackStoreName)) {
				database.createObjectStore(starterPackStoreName, { keyPath: 'id' });
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error('Could not open offline storage.'));
	});
}

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error('Offline storage failed.'));
	});
}

async function transact<T>(
	storeName: string,
	mode: IDBTransactionMode,
	operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
	const database = await openDatabase();
	try {
		return await new Promise<T>((resolve, reject) => {
			const transaction = database.transaction(storeName, mode);
			const request = operation(transaction.objectStore(storeName));
			let result: T;
			request.onsuccess = () => {
				result = request.result;
			};
			request.onerror = () => reject(request.error ?? new Error('Offline storage failed.'));
			transaction.oncomplete = () => resolve(result);
			transaction.onerror = () =>
				reject(transaction.error ?? new Error('Offline storage transaction failed.'));
			transaction.onabort = () =>
				reject(transaction.error ?? new Error('Offline storage transaction was cancelled.'));
		});
	} finally {
		database.close();
	}
}

function mergeLegacySetIntoSnapshot(
	activeRecord: ActiveWorkoutRecord | null,
	legacy: QueuedWorkoutSet
): { record: ActiveWorkoutRecord | null; changed: boolean } {
	if (!activeRecord || activeRecord.workout.id !== legacy.sessionId) {
		return { record: activeRecord, changed: false };
	}
	const exerciseIndex = activeRecord.workout.exercises.findIndex(
		(exercise) => exercise.id === legacy.sessionExerciseId
	);
	if (exerciseIndex === -1) return { record: activeRecord, changed: false };
	const exercise = activeRecord.workout.exercises[exerciseIndex];
	if (exercise.sets.some((set) => set.id === legacy.id)) {
		return { record: activeRecord, changed: false };
	}
	const normalized = normalizeLoggedSet(
		{
			reps: legacy.reps,
			durationSeconds: legacy.durationSeconds ?? null,
			bouts: legacy.bouts ?? null,
			displayWeightG: legacy.displayWeightG,
			type: legacy.type,
			rir: legacy.rir,
			rpeX10: legacy.rpeX10,
			notes: legacy.notes,
			barId: legacy.barId,
			platesPerSideG: legacy.platesPerSideG,
			sides: legacy.sides ?? null
		},
		exercise.loadType
	);
	const lastPos = exercise.sets.reduce((maxPos, set) => Math.max(maxPos, set.position), -1);
	const mergedSet: ActiveWorkoutSet = {
		id: legacy.id,
		position: lastPos + 1,
		type: normalized.type,
		reps: normalized.reps,
		durationSeconds: normalized.durationSeconds,
		bouts: normalized.bouts,
		displayWeightG: normalized.displayWeightG,
		rir: normalized.rir,
		rpeX10: normalized.rpeX10,
		notes: normalized.notes,
		barId: normalized.barId,
		plateConfigurationJson: normalized.platesPerSideG
			? JSON.stringify(normalized.platesPerSideG)
			: null,
		sides: normalized.sides
	};
	const exercises = activeRecord.workout.exercises.map((item, index) =>
		index === exerciseIndex ? { ...item, sets: [...item.sets, mergedSet] } : item
	);
	return {
		record: {
			...activeRecord,
			dirty: true,
			savedAt: Date.now(),
			workout: {
				...activeRecord.workout,
				exercises
			}
		},
		changed: true
	};
}

function legacyToAction(legacy: QueuedWorkoutSet, seq: number): QueuedWorkoutAction {
	return {
		actionId: crypto.randomUUID(),
		seq,
		queuedAt: legacy.queuedAt,
		sessionId: legacy.sessionId,
		type: 'log_set',
		set: {
			id: legacy.id,
			sessionExerciseId: legacy.sessionExerciseId,
			completedAt: legacy.queuedAt,
			reps: legacy.reps,
			durationSeconds: legacy.durationSeconds ?? null,
			bouts: legacy.bouts ?? null,
			displayWeightG: legacy.displayWeightG,
			type: legacy.type,
			rir: legacy.rir,
			rpeX10: legacy.rpeX10,
			notes: legacy.notes,
			barId: legacy.barId,
			platesPerSideG: legacy.platesPerSideG,
			sides: legacy.sides ?? null
		}
	};
}

/**
 * Migrates any legacy v2 `pending-workout-sets` entries into the ordered v3 `workout-actions`
 * store and merges missing sets into the active-workout snapshot without duplicating them.
 */
export async function migrateLegacyPendingSets(): Promise<number> {
	if (!hasIndexedDb()) {
		if (memoryPendingSets.size === 0) return 0;
		const legacySets = [...memoryPendingSets.values()].sort((a, b) => a.queuedAt - b.queuedAt);
		const existingSetIds = new Set<string>();
		let maxSeq = 0;
		for (const action of memoryActions.values()) {
			maxSeq = Math.max(maxSeq, action.seq);
			if (action.type === 'log_set') existingSetIds.add(action.set.id);
		}
		let active = memoryActiveRecord;
		let migrated = 0;
		for (const legacy of legacySets) {
			if (!existingSetIds.has(legacy.id)) {
				const action = legacyToAction(legacy, ++maxSeq);
				memoryActions.set(action.actionId, action);
				existingSetIds.add(legacy.id);
				migrated += 1;
			}
			active = mergeLegacySetIntoSnapshot(active, legacy).record;
		}
		memoryActiveRecord = active;
		memoryPendingSets.clear();
		return migrated;
	}

	const database = await openDatabase();
	try {
		return await new Promise<number>((resolve, reject) => {
			const tx = database.transaction(
				[pendingSetStoreName, actionStoreName, activeWorkoutStoreName],
				'readwrite'
			);
			const legacyStore = tx.objectStore(pendingSetStoreName);
			const actionStore = tx.objectStore(actionStoreName);
			const activeStore = tx.objectStore(activeWorkoutStoreName);
			let migrated = 0;

			Promise.all([
				idbRequest<QueuedWorkoutSet[]>(legacyStore.getAll()),
				idbRequest<QueuedWorkoutAction[]>(actionStore.getAll()),
				idbRequest<ActiveWorkoutRecord | undefined>(activeStore.get('active'))
			])
				.then(([legacySets, existingActions, activeRecord]) => {
					if (legacySets.length === 0) return;
					const sorted = [...legacySets].sort((a, b) => a.queuedAt - b.queuedAt);
					const existingSetIds = new Set<string>();
					let maxSeq = 0;
					for (const action of existingActions) {
						maxSeq = Math.max(maxSeq, action.seq);
						if (action.type === 'log_set') existingSetIds.add(action.set.id);
					}
					let nextActive = activeRecord ?? null;
					let activeChanged = false;
					for (const legacy of sorted) {
						if (!existingSetIds.has(legacy.id)) {
							actionStore.put(plainClone(legacyToAction(legacy, ++maxSeq)));
							existingSetIds.add(legacy.id);
							migrated += 1;
						}
						const merged = mergeLegacySetIntoSnapshot(nextActive, legacy);
						nextActive = merged.record;
						activeChanged = activeChanged || merged.changed;
						legacyStore.delete(legacy.id);
					}
					if (activeChanged && nextActive) {
						activeStore.put(plainClone(nextActive));
					}
				})
				.catch((error) => {
					tx.abort();
					reject(error);
				});

			tx.oncomplete = () => resolve(migrated);
			tx.onerror = () => reject(tx.error ?? new Error('Could not migrate offline workout queue.'));
			tx.onabort = () => reject(tx.error ?? new Error('Offline workout migration was cancelled.'));
		});
	} finally {
		database.close();
	}
}

export async function loadOfflineWorkoutStorage(): Promise<{
	activeRecord: ActiveWorkoutRecord | null;
	actions: QueuedWorkoutAction[];
	starterPack: WorkoutStarterPack | null;
}> {
	await migrateLegacyPendingSets();
	if (!hasIndexedDb()) {
		return {
			activeRecord: memoryActiveRecord ? plainClone(memoryActiveRecord) : null,
			actions: [...memoryActions.values()]
				.sort((a, b) => a.seq - b.seq)
				.map((action) => plainClone(action)),
			starterPack: memoryStarterPack ? plainClone(memoryStarterPack.pack) : null
		};
	}

	const database = await openDatabase();
	try {
		return await new Promise((resolve, reject) => {
			const tx = database.transaction(
				[activeWorkoutStoreName, actionStoreName, starterPackStoreName],
				'readonly'
			);
			let activeRecord: ActiveWorkoutRecord | null = null;
			let actions: QueuedWorkoutAction[] = [];
			let starterPack: WorkoutStarterPack | null = null;

			Promise.all([
				idbRequest<ActiveWorkoutRecord | undefined>(
					tx.objectStore(activeWorkoutStoreName).get('active')
				),
				idbRequest<QueuedWorkoutAction[]>(tx.objectStore(actionStoreName).getAll()),
				idbRequest<StarterPackRecord | undefined>(
					tx.objectStore(starterPackStoreName).get('current')
				)
			])
				.then(([active, rawActions, pack]) => {
					activeRecord = active ?? null;
					actions = rawActions.sort((a, b) => a.seq - b.seq);
					starterPack = pack?.pack ?? null;
				})
				.catch((error) => {
					tx.abort();
					reject(error);
				});

			tx.oncomplete = () => resolve({ activeRecord, actions, starterPack });
			tx.onerror = () => reject(tx.error ?? new Error('Could not load offline workout storage.'));
			tx.onabort = () => reject(tx.error ?? new Error('Offline storage load was cancelled.'));
		});
	} finally {
		database.close();
	}
}

export async function commitWorkoutMutation(input: {
	activeRecord?: ActiveWorkoutRecord | null;
	actions?: QueuedWorkoutAction[];
}) {
	const cleanActive =
		input.activeRecord === undefined
			? undefined
			: input.activeRecord
				? plainClone(input.activeRecord)
				: null;
	const cleanActions =
		input.actions === undefined ? undefined : input.actions.map((action) => plainClone(action));

	if (!hasIndexedDb()) {
		if (cleanActive !== undefined) {
			memoryActiveRecord = cleanActive;
		}
		if (cleanActions !== undefined) {
			memoryActions = new Map(cleanActions.map((action) => [action.actionId, action]));
		}
		return;
	}

	const stores: string[] = [];
	if (cleanActive !== undefined) stores.push(activeWorkoutStoreName);
	if (cleanActions !== undefined) stores.push(actionStoreName);
	if (stores.length === 0) return;

	const database = await openDatabase();
	try {
		await new Promise<void>((resolve, reject) => {
			const tx = database.transaction(stores, 'readwrite');
			if (cleanActive !== undefined) {
				const activeStore = tx.objectStore(activeWorkoutStoreName);
				if (cleanActive === null) activeStore.delete('active');
				else activeStore.put(cleanActive);
			}
			if (cleanActions !== undefined) {
				const actionStore = tx.objectStore(actionStoreName);
				actionStore.clear();
				for (const action of cleanActions) {
					actionStore.put(action);
				}
			}
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error ?? new Error('Could not save offline workout changes.'));
			tx.onabort = () => reject(tx.error ?? new Error('Offline workout save was cancelled.'));
		});
	} finally {
		database.close();
	}
}

export async function listQueuedWorkoutActions(): Promise<QueuedWorkoutAction[]> {
	await migrateLegacyPendingSets();
	if (!hasIndexedDb()) {
		return [...memoryActions.values()]
			.sort((a, b) => a.seq - b.seq)
			.map((action) => plainClone(action));
	}
	const actions = await transact<QueuedWorkoutAction[]>(actionStoreName, 'readonly', (store) =>
		store.getAll()
	);
	return actions.sort((a, b) => a.seq - b.seq);
}

export async function removeQueuedWorkoutAction(actionId: string) {
	if (!hasIndexedDb()) {
		memoryActions.delete(actionId);
		return;
	}
	await transact(actionStoreName, 'readwrite', (store) => store.delete(actionId));
}

export async function saveWorkoutStarterPack(pack: WorkoutStarterPack) {
	const record: StarterPackRecord = plainClone({ id: 'current', pack, savedAt: Date.now() });
	if (!hasIndexedDb()) {
		memoryStarterPack = record;
		return;
	}
	await transact(starterPackStoreName, 'readwrite', (store) => store.put(record));
}

export async function getWorkoutStarterPackSnapshot(): Promise<WorkoutStarterPack | null> {
	if (!hasIndexedDb()) {
		return memoryStarterPack ? plainClone(memoryStarterPack.pack) : null;
	}
	const record = await transact<StarterPackRecord | undefined>(
		starterPackStoreName,
		'readonly',
		(store) => store.get('current')
	);
	return record?.pack ?? null;
}

export async function queueWorkoutSet(input: QueuedWorkoutSet) {
	const clean = plainClone(input);
	if (!hasIndexedDb()) {
		memoryPendingSets.set(clean.id, clean);
		return;
	}
	await transact(pendingSetStoreName, 'readwrite', (store) => store.put(clean));
}

export async function removeQueuedWorkoutSet(id: string) {
	if (!hasIndexedDb()) {
		memoryPendingSets.delete(id);
		return;
	}
	await transact(pendingSetStoreName, 'readwrite', (store) => store.delete(id));
}

export async function listQueuedWorkoutSets(): Promise<QueuedWorkoutSet[]> {
	if (!hasIndexedDb()) {
		return [...memoryPendingSets.values()].map((set) => plainClone(set));
	}
	return transact(pendingSetStoreName, 'readonly', (store) => store.getAll());
}

export async function saveActiveWorkoutSnapshot<T>(
	workout: T,
	options?: { startedOffline?: boolean; dirty?: boolean }
) {
	const record = plainClone({
		id: 'active' as const,
		workout,
		startedOffline: options?.startedOffline ?? false,
		dirty: options?.dirty ?? false,
		savedAt: Date.now()
	});
	if (!hasIndexedDb()) {
		memoryActiveRecord = record as unknown as ActiveWorkoutRecord;
		return;
	}
	await transact(activeWorkoutStoreName, 'readwrite', (store) => store.put(record));
}

export async function getActiveWorkoutSnapshot<T>(): Promise<T | null> {
	if (!hasIndexedDb()) {
		return (memoryActiveRecord?.workout as unknown as T) ?? null;
	}
	const snapshot = await transact<{ id: string; workout: T; savedAt: number } | undefined>(
		activeWorkoutStoreName,
		'readonly',
		(store) => store.get('active')
	);
	return snapshot?.workout ?? null;
}

export async function clearActiveWorkoutSnapshot() {
	if (!hasIndexedDb()) {
		memoryActiveRecord = null;
		return;
	}
	await transact(activeWorkoutStoreName, 'readwrite', (store) => store.delete('active'));
}

/** Deletes everything Ascend keeps in this browser: the offline queue and saved timers. */
export async function clearLocalAscendData() {
	memoryPendingSets.clear();
	memoryActiveRecord = null;
	memoryActions.clear();
	memoryStarterPack = null;
	if (typeof localStorage !== 'undefined') {
		for (const key of Object.keys(localStorage)) {
			if (key.startsWith('ascend:')) localStorage.removeItem(key);
		}
	}
	if (!hasIndexedDb()) return;
	await new Promise<void>((resolve, reject) => {
		const request = indexedDB.deleteDatabase(databaseName);
		request.onsuccess = () => resolve();
		// Another tab still has it open; it is removed once that tab closes.
		request.onblocked = () => resolve();
		request.onerror = () => reject(request.error ?? new Error('Could not clear offline storage.'));
	});
}
