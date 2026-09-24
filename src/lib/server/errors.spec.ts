import { describe, expect, it } from 'vitest';
import { UNEXPECTED_ERROR_MESSAGE, UserError, toAppError, validationAppError } from './errors';

describe('toAppError', () => {
	it('passes a user-facing message through', () => {
		expect(toAppError(new UserError('Today is a rest day.'))).toEqual({
			message: 'Today is a rest day.',
			userFacing: true
		});
	});

	it('hides the details of unexpected errors', () => {
		expect(toAppError(new Error('SQLITE_CONSTRAINT: UNIQUE failed: exercises.name'))).toEqual({
			message: UNEXPECTED_ERROR_MESSAGE
		});
		expect(toAppError('boom')).toEqual({ message: UNEXPECTED_ERROR_MESSAGE });
	});
});

describe('validationAppError', () => {
	it('shows the first validation issue', () => {
		expect(validationAppError([{ message: 'The bouts must add up to the set total.' }])).toEqual({
			message: 'Check the entered values: The bouts must add up to the set total.',
			userFacing: true
		});
	});
});
