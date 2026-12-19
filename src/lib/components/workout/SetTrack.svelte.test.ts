import { describe, expect, test, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import SetTrack from './SetTrack.svelte';

describe('SetTrack', () => {
	test('keeps a pending offline set interactive so it can be edited or deleted', async () => {
		const onSelect = vi.fn();
		render(SetTrack, {
			sets: [
				{
					reps: 10,
					durationSeconds: null,
					displayWeightG: 60_000,
					pending: true
				}
			],
			setCount: 3,
			current: true,
			onSelect
		});

		const button = screen.getByRole('button', { name: /Set 1:.*Edit/i });
		expect(button).toBeEnabled();

		await fireEvent.click(button);
		expect(onSelect).toHaveBeenCalledWith(0);
	});
});
