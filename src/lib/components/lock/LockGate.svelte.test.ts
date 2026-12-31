import { createRawSnippet } from 'svelte';
import { expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { access } from '$lib/client/lock.svelte';
import LockGate from './LockGate.svelte';

vi.mock('$lib/client/lock.svelte', () => ({
	lock: { ready: true, locked: true, enabled: true, problem: '' },
	access: vi.fn(),
	lockNow: vi.fn()
}));

test('checks exactly once at four characters, then clears and refocuses after an error', async () => {
	render(LockGate, { children: createRawSnippet(() => ({ render: () => '<div></div>' })) });
	const field = screen.getByLabelText('Passcode');
	const check = vi.mocked(access);
	check.mockClear();
	await fireEvent.input(field, { target: { value: 'A!b3' } });
	expect(field).toHaveValue('Ab3');
	expect(check).not.toHaveBeenCalled();

	let fail!: (reason: Error) => void;
	check.mockReturnValueOnce(
		new Promise((_, reject) => {
			fail = reject;
		})
	);
	await fireEvent.input(field, { target: { value: 'Ab34' } });
	await fireEvent.keyDown(field, { key: 'Enter' });
	expect(field).toHaveAttribute('readonly');
	expect(check).toHaveBeenCalledExactlyOnceWith({ action: 'unlock', code: 'Ab34' });

	fail(new Error('Incorrect passcode.'));
	await screen.findByText('Incorrect passcode.');
	await waitFor(() => expect(field).toHaveFocus());
	expect(field).toHaveValue('');
	await fireEvent.input(field, { target: { value: '9a8B' } });
	expect(check).toHaveBeenCalledTimes(2);
	expect(check).toHaveBeenLastCalledWith({ action: 'unlock', code: '9a8B' });
});
