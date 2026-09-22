import type { Handle } from '@sveltejs/kit';
import { initDatabase } from '$lib/server/db/migrate';

await initDatabase().catch((e) => {
	console.error('[ascend] database init failed', e);
});

export const handle: Handle = async ({ event, resolve }) => {
	return resolve(event);
};
