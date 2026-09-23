import { describe, expect, it } from 'vitest';
import { errorMessage } from './errors';

describe('errorMessage', () => {
	it('reads the message a remote function rejected with', () => {
		expect(errorMessage({ status: 400, body: { message: 'Choose a model first.' } }, 'x')).toBe(
			'Choose a model first.'
		);
	});

	it('reads ordinary errors and falls back otherwise', () => {
		expect(errorMessage(new Error('Offline'), 'x')).toBe('Offline');
		expect(errorMessage(undefined, 'Request failed')).toBe('Request failed');
	});
});
