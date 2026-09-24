/**
 * The message to show for a failed request. Remote functions reject with an HttpError (not an
 * Error instance) whose text is in `body.message`. Its message is shown when the server marked
 * it as meant for the user, or for deliberate 4xx errors; unexpected server failures fall back
 * to the caller's own wording. Ordinary Errors thrown in the browser show their message.
 */
export function errorMessage(error: unknown, fallback: string): string {
	if (error && typeof error === 'object' && 'body' in error) {
		const { body, status } = error as {
			body?: { message?: unknown; userFacing?: unknown };
			status?: unknown;
		};
		const message = body?.message;
		const deliberate = body?.userFacing === true || (typeof status === 'number' && status < 500);
		return typeof message === 'string' && message && deliberate ? message : fallback;
	}
	if (error instanceof Error && error.message) return error.message;
	return fallback;
}
