import type { Handle, HandleServerError, HandleValidationError } from '@sveltejs/kit';
import { initDatabase } from '$lib/server/db/migrate';
import { startAutomaticBackups } from '$lib/server/backup/automatic';
import { UserError, toAppError, validationAppError } from '$lib/server/errors';

if (process.env.CAPACITOR !== '1') {
	await initDatabase();
	startAutomaticBackups();
}

export const handle: Handle = async ({ event, resolve }) => {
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
