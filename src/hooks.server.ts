import type { Handle } from '@sveltejs/kit';
import { initDatabase } from '$lib/server/db/migrate';

await initDatabase();

export const handle: Handle = async ({ event, resolve }) => {
	return resolve(event);
};
