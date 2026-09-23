/**
 * The message to show for a failed request. Remote functions reject with an HttpError whose text
 * is in `body.message` (it is not an Error instance), while client code throws ordinary Errors.
 */
export function errorMessage(error: unknown, fallback: string): string {
	if (error && typeof error === 'object' && 'body' in error) {
		const message = (error as { body?: { message?: unknown } }).body?.message;
		if (typeof message === 'string' && message) return message;
	}
	if (error instanceof Error && error.message) return error.message;
	return fallback;
}
