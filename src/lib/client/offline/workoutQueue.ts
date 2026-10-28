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

const databaseName = 'ascend-offline';
const pendingSetStoreName = 'pending-workout-sets';
const activeWorkoutStoreName = 'active-workout';

function openDatabase(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(databaseName, 2);
		request.onupgradeneeded = () => {
			if (!request.result.objectStoreNames.contains(pendingSetStoreName)) {
				request.result.createObjectStore(pendingSetStoreName, { keyPath: 'id' });
			}
			if (!request.result.objectStoreNames.contains(activeWorkoutStoreName)) {
				request.result.createObjectStore(activeWorkoutStoreName, { keyPath: 'id' });
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error('Could not open offline storage.'));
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

export async function queueWorkoutSet(input: QueuedWorkoutSet) {
	await transact(pendingSetStoreName, 'readwrite', (store) => store.put(input));
}

export async function removeQueuedWorkoutSet(id: string) {
	await transact(pendingSetStoreName, 'readwrite', (store) => store.delete(id));
}

export async function listQueuedWorkoutSets(): Promise<QueuedWorkoutSet[]> {
	return transact(pendingSetStoreName, 'readonly', (store) => store.getAll());
}

export async function saveActiveWorkoutSnapshot<T>(workout: T) {
	await transact(activeWorkoutStoreName, 'readwrite', (store) =>
		store.put({ id: 'active', workout, savedAt: Date.now() })
	);
}

export async function getActiveWorkoutSnapshot<T>(): Promise<T | null> {
	const snapshot = await transact<{ id: string; workout: T; savedAt: number } | undefined>(
		activeWorkoutStoreName,
		'readonly',
		(store) => store.get('active')
	);
	return snapshot?.workout ?? null;
}

export async function clearActiveWorkoutSnapshot() {
	await transact(activeWorkoutStoreName, 'readwrite', (store) => store.delete('active'));
}

/** Deletes everything Ascend keeps in this browser: the offline queue and saved timers. */
export async function clearLocalAscendData() {
	for (const key of Object.keys(localStorage)) {
		if (key.startsWith('ascend:')) localStorage.removeItem(key);
	}
	await new Promise<void>((resolve, reject) => {
		const request = indexedDB.deleteDatabase(databaseName);
		request.onsuccess = () => resolve();
		// Another tab still has it open; it is removed once that tab closes.
		request.onblocked = () => resolve();
		request.onerror = () => reject(request.error ?? new Error('Could not clear offline storage.'));
	});
}
