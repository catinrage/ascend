export type QueuedWorkoutSet = {
	id: string;
	sessionId: string;
	sessionExerciseId: string;
	reps: number;
	displayWeightG: number;
	type: 'warmup' | 'working' | 'backoff' | 'drop' | 'failure' | 'amrap' | 'technique' | 'other';
	rir: number | null;
	rpeX10: number | null;
	notes: string | null;
	queuedAt: number;
};

const databaseName = 'ascend-offline';
const storeName = 'pending-workout-sets';

function openDatabase(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(databaseName, 1);
		request.onupgradeneeded = () => {
			if (!request.result.objectStoreNames.contains(storeName)) {
				request.result.createObjectStore(storeName, { keyPath: 'id' });
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error('Could not open offline storage.'));
	});
}

async function transact<T>(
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
	await transact('readwrite', (store) => store.put(input));
}

export async function removeQueuedWorkoutSet(id: string) {
	await transact('readwrite', (store) => store.delete(id));
}

export async function listQueuedWorkoutSets(): Promise<QueuedWorkoutSet[]> {
	return transact('readonly', (store) => store.getAll());
}
