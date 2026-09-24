// Errors meant for the person using the app. Services throw UserError with a message that
// is safe and useful to show; anything else is unexpected and reaches the UI only as a
// generic message, so internals (SQL, file paths) never leak.
import type { HandleValidationError } from '@sveltejs/kit';

type ValidationIssues = Parameters<HandleValidationError>[0]['issues'];

export class UserError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'UserError';
	}
}

export const UNEXPECTED_ERROR_MESSAGE = 'Something went wrong. Try again.';

/** The App.Error sent to the client for an error thrown on the server. */
export function toAppError(error: unknown): App.Error {
	if (error instanceof UserError) return { message: error.message, userFacing: true };
	return { message: UNEXPECTED_ERROR_MESSAGE };
}

/** The App.Error for remote-function input that failed validation. */
export function validationAppError(issues: ValidationIssues): App.Error {
	const issue = issues[0];
	return {
		message: issue ? `Check the entered values: ${issue.message}` : 'Check the entered values.',
		userFacing: true
	};
}
