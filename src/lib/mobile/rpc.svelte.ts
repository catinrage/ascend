import { ZodError, type ZodType } from 'zod';
import { UserError } from '$lib/core/errors';
import { ensureMobileReady, persistMobileDatabase } from './sqlite';

let mobileDataVersion = $state(0);

export function invalidateMobileQueries(): void {
	mobileDataVersion += 1;
}

export type MobileQueryPromise<T> = Promise<T> & {
	refresh: () => Promise<void>;
};

type QueryRunner<T> = () => Promise<T>;

function attachRefresh<T>(promise: Promise<T>, onRefresh: () => void): MobileQueryPromise<T> {
	const wrapped = promise as MobileQueryPromise<T>;
	wrapped.refresh = async () => {
		onRefresh();
	};
	return wrapped;
}

function parseInput<S extends ZodType>(schema: S, input: unknown): ReturnType<S['parse']> {
	try {
		return schema.parse(input) as ReturnType<S['parse']>;
	} catch (error) {
		if (error instanceof ZodError) {
			const issue = error.issues[0];
			throw new UserError(
				issue ? `Check the entered values: ${issue.message}` : 'Check the entered values.'
			);
		}
		throw error;
	}
}

export function query<T>(fn: QueryRunner<T>): () => MobileQueryPromise<T>;
export function query<S extends ZodType, T>(
	schema: S,
	fn: (input: ReturnType<S['parse']>) => Promise<T>
): (input: Parameters<S['parse']>[0]) => MobileQueryPromise<T>;
export function query<S extends ZodType, T>(
	schemaOrFn: S | QueryRunner<T>,
	maybeFn?: (input: ReturnType<S['parse']>) => Promise<T>
) {
	let version = $state(0);
	const bump = () => {
		version += 1;
	};
	if (typeof schemaOrFn === 'function') {
		const fn = schemaOrFn;
		return () => {
			// Read reactive versions synchronously before the first await so $derived re-runs on invalidation.
			void mobileDataVersion;
			void version;
			const task = (async () => {
				await ensureMobileReady();
				return fn();
			})();
			return attachRefresh(task, bump);
		};
	}
	const schema = schemaOrFn;
	const fn = maybeFn!;
	return (input: Parameters<S['parse']>[0]) => {
		void mobileDataVersion;
		void version;
		const task = (async () => {
			const parsed = parseInput(schema, input);
			await ensureMobileReady();
			return fn(parsed);
		})();
		return attachRefresh(task, bump);
	};
}

export function command<S extends ZodType, T>(
	schema: S,
	fn: (input: ReturnType<S['parse']>) => Promise<T>
): (input: Parameters<S['parse']>[0]) => Promise<T> {
	return async (input: Parameters<S['parse']>[0]) => {
		const parsed = parseInput(schema, input);
		await ensureMobileReady();
		const result = await fn(parsed);
		await persistMobileDatabase();
		invalidateMobileQueries();
		if (typeof window !== 'undefined') window.dispatchEvent(new Event('ascend-data-changed'));
		return result;
	};
}
