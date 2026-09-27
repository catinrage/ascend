import { describe, expect, test, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import SetLogger from './SetLogger.svelte';

const base = {
	id: 'lat-pulldown',
	loadType: 'cable',
	timed: false,
	heading: 'Set 2 of 3',
	lastSession: '10.0 kg × 12',
	bars: [],
	plates: [],
	onCancelEdit: () => {}
};

describe('logging a set', () => {
	test('prefills the suggested set and logs it in one tap', async () => {
		const onSubmit = vi.fn(async () => {});
		render(SetLogger, {
			...base,
			suggestion: { weightG: 10_000, reps: 12, durationSeconds: null },
			onSubmit
		});
		expect(screen.getByText('Set 2 of 3')).toBeInTheDocument();
		expect(screen.getByLabelText('Weight')).toHaveValue('10');
		expect(screen.getByLabelText('Reps')).toHaveValue('12');

		await fireEvent.click(screen.getByRole('button', { name: /log set/i }));

		expect(onSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ displayWeightG: 10_000, reps: 12, bouts: null, type: 'working' })
		);
	});

	test('steps weight and reps with the − and + buttons', async () => {
		const onSubmit = vi.fn(async () => {});
		render(SetLogger, {
			...base,
			suggestion: { weightG: 10_000, reps: 12, durationSeconds: null },
			onSubmit
		});
		await fireEvent.click(screen.getByRole('button', { name: 'More weight' }));
		await fireEvent.click(screen.getByRole('button', { name: 'Less reps' }));
		await fireEvent.click(screen.getByRole('button', { name: /log set/i }));

		expect(onSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ displayWeightG: 12_500, reps: 11 })
		);
	});

	test('asks for the weight before logging a loaded exercise', async () => {
		const onSubmit = vi.fn(async () => {});
		render(SetLogger, {
			...base,
			lastSession: null,
			suggestion: { weightG: null, reps: 12, durationSeconds: null },
			onSubmit
		});
		await fireEvent.click(screen.getByRole('button', { name: /log set/i }));

		expect(onSubmit).not.toHaveBeenCalled();
		expect(screen.getByRole('alert')).toHaveTextContent('Enter the weight you used.');
	});

	test('keeps the weight out of the way for bodyweight exercises', async () => {
		const onSubmit = vi.fn(async () => {});
		render(SetLogger, {
			...base,
			loadType: 'bodyweight',
			suggestion: { weightG: null, reps: 15, durationSeconds: null },
			onSubmit
		});
		expect(screen.queryByLabelText('Weight')).not.toBeInTheDocument();
		await fireEvent.click(screen.getByRole('button', { name: /log set/i }));

		expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ displayWeightG: 0, reps: 15 }));
	});
});
