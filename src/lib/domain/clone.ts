/**
 * Deep-clones plain data structures (primitives, arrays, plain objects, Date, Uint8Array)
 * while unwrapping any Svelte 5 `$state` Proxy wrappers that would cause `structuredClone`
 * or `IDBObjectStore.put` to throw `DataCloneError`.
 */
export function plainClone<T>(value: T): T {
	if (value === null || typeof value !== 'object') return value;
	if (Array.isArray(value)) return value.map((item) => plainClone(item)) as unknown as T;
	if (value instanceof Uint8Array) return value.slice() as unknown as T;
	if (value instanceof Date) return new Date(value.getTime()) as unknown as T;
	const copy: Record<string, unknown> = {};
	for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
		copy[key] = plainClone(entry);
	}
	return copy as T;
}
