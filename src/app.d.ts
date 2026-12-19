// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	const __ASCEND_LOCAL_DB__: boolean;
	const __ASCEND_APP_VERSION__: string;

	namespace App {
		interface Error {
			message: string;
			/** Set when the message was written for the user (see $lib/server/errors). */
			userFacing?: boolean;
		}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
