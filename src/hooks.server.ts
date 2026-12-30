import type { Handle, HandleServerError, HandleValidationError } from '@sveltejs/kit';
import { initDatabase } from '$lib/server/db/migrate';
import { authorized } from '$lib/server/lock';
import { startHabitReminders } from '$lib/server/habit-reminders';
import { building } from '$app/environment';
import { startAutomaticBackups } from '$lib/server/backup/automatic';
import { UserError, toAppError, validationAppError } from '$lib/server/errors';

if (process.env.CAPACITOR !== '1') {
	await initDatabase();
	startAutomaticBackups();
	if (!building && !process.env.VITEST) {
		const stop = startHabitReminders();
		import.meta.hot?.dispose(stop);
	}
}

export const handle: Handle = async ({ event, resolve }) => {
	const route = event.route.id;
	// Only the client-rendered shell and the lock endpoint are public.
	const shell =
		!event.isRemoteRequest &&
		event.request.method === 'GET' &&
		(route === '/' || route?.startsWith('/(app)/'));
	if (!shell && (event.isRemoteRequest || route !== '/api/lock') && !authorized(event)) {
		return new Response('Locked', { status: 401, headers: { 'cache-control': 'no-store' } });
	}
	return resolve(event);
};

export const handleError: HandleServerError = ({ error, event, status, message }) => {
	if (error instanceof UserError) return toAppError(error);
	// Not found and similar keep SvelteKit's own short message.
	if (status < 500) return { message };
	console.error(`[error] ${event.request.method} ${event.url.pathname}`, error);
	return toAppError(error);
};

export const handleValidationError: HandleValidationError = ({ issues }) =>
	validationAppError(issues);
