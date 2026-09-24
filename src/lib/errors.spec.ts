import { describe, expect, it } from 'vitest';
import { errorMessage } from './errors';

describe('errorMessage', () => {
	it('shows the message of a user-facing server error', () => {
		const rejected = { status: 500, body: { message: 'Today is a rest day.', userFacing: true } };
		expect(errorMessage(rejected, 'Could not start.')).toBe('Today is a rest day.');
	});

	it('shows messages of deliberate client errors (4xx)', () => {
		const rejected = { status: 400, body: { message: 'Enter the proxy host.' } };
		expect(errorMessage(rejected, 'Could not save.')).toBe('Enter the proxy host.');
	});

	it('uses the fallback for unexpected server errors', () => {
		const rejected = { status: 500, body: { message: 'Something went wrong. Try again.' } };
		expect(errorMessage(rejected, 'Could not save the set.')).toBe('Could not save the set.');
	});

	it('uses the message of ordinary errors thrown in the browser', () => {
		expect(errorMessage(new Error('No active workout was found.'), 'x')).toBe(
			'No active workout was found.'
		);
		expect(errorMessage(undefined, 'Could not save.')).toBe('Could not save.');
	});
});
