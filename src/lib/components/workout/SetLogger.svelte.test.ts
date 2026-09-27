import { describe, expect, test, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import SetLogger from './SetLogger.svelte';

const base = {
	id: 'lat-pulldown',
	loadType: 'cable',
	timed: false,
	submitLabel: 'Log set 2',
	lastSession: '10 kg × 12',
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
		expect(screen.getByRole('textbox', { name: 'Weight' })).toHaveValue('10');
		expect(screen.getByRole('textbox', { name: 'Reps' })).toHaveValue('12');

		await fireEvent.click(screen.getByRole('button', { name: /log set 2/i }));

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
		await fireEvent.click(screen.getByRole('button', { name: /log set 2/i }));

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
		await fireEvent.click(screen.getByRole('button', { name: /log set 2/i }));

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
		expect(screen.queryByRole('textbox', { name: 'Weight' })).not.toBeInTheDocument();
		await fireEvent.click(screen.getByRole('button', { name: /log set 2/i }));

		expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ displayWeightG: 0, reps: 15 }));
	});
});

describe('correcting a set', () => {
	test('offers delete only when the set can be deleted', async () => {
		const onDelete = vi.fn(async () => {});
		render(SetLogger, {
			...base,
			suggestion: { weightG: null, reps: null, durationSeconds: null },
			editing: {
				id: 'set-2',
				position: 1,
				type: 'working',
				reps: 14,
				durationSeconds: null,
				displayWeightG: 15_000,
				rir: null,
				rpeX10: null,
				notes: null,
				barId: null
			},
			onSubmit: vi.fn(async () => {}),
			onDelete
		});
		expect(screen.getByText('Editing set 2')).toBeInTheDocument();
		expect(screen.getByRole('textbox', { name: 'Weight' })).toHaveValue('15');
		expect(screen.getByRole('button', { name: /save correction/i })).toBeInTheDocument();

		await fireEvent.click(screen.getByRole('button', { name: /delete/i }));
		expect(onDelete).toHaveBeenCalled();
	});
});
