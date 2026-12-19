// Errors meant for the person using the app. Services throw UserError with a message that
// is safe and useful to show; anything else is unexpected and reaches the UI only as a
// generic message, so internals (SQL, file paths) never leak.

export class UserError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'UserError';
	}
}

export const UNEXPECTED_ERROR_MESSAGE = 'Something went wrong. Try again.';
