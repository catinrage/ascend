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
			suggestion: { weightG: 10_000, reps: 12, durationSeconds: null, sides: null },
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
			suggestion: { weightG: 10_000, reps: 12, durationSeconds: null, sides: null },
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
			suggestion: { weightG: null, reps: 12, durationSeconds: null, sides: null },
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
			suggestion: { weightG: null, reps: 15, durationSeconds: null, sides: null },
			onSubmit
		});
		expect(screen.queryByRole('textbox', { name: 'Weight' })).not.toBeInTheDocument();
		await fireEvent.click(screen.getByRole('button', { name: /log set 2/i }));

		expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ displayWeightG: 0, reps: 15 }));
	});

	test('switches a bodyweight exercise to assisted or added weight', async () => {
		const onSubmit = vi.fn(async () => {});
		render(SetLogger, {
			...base,
			id: 'dips',
			loadType: 'bodyweight',
			suggestion: { weightG: null, reps: 10, durationSeconds: null, sides: null },
			onSubmit
		});

		await fireEvent.click(screen.getByRole('button', { name: '− Assisted' }));
		expect(screen.getByRole('textbox', { name: 'Assistance' })).toBeInTheDocument();
		expect(screen.getByText(/counterweight or band helping lift you/i)).toBeInTheDocument();
		await fireEvent.input(screen.getByRole('textbox', { name: 'Assistance' }), {
			target: { value: '20' }
		});
		await fireEvent.click(screen.getByRole('button', { name: /log set 2/i }));

		expect(onSubmit).toHaveBeenLastCalledWith(
			expect.objectContaining({
				loadType: 'bodyweight_assisted',
				displayWeightG: 20_000,
				reps: 10
			})
		);

		await fireEvent.click(screen.getByRole('button', { name: '+ Weight' }));
		await fireEvent.input(screen.getByRole('textbox', { name: 'Weight' }), {
			target: { value: '12.5' }
		});
		await fireEvent.click(screen.getByRole('button', { name: /log set 2/i }));

		expect(onSubmit).toHaveBeenLastCalledWith(
			expect.objectContaining({
				loadType: 'bodyweight_plus_weight',
				displayWeightG: 12_500,
				reps: 10
			})
		);
	});

	test('logs hyperextensions (other) empty or with added weight', async () => {
		const onSubmit = vi.fn(async () => {});
		render(SetLogger, {
			...base,
			id: 'hyperextensions',
			loadType: 'other',
			suggestion: { weightG: null, reps: 15, durationSeconds: null, sides: null },
			onSubmit
		});

		expect(screen.queryByRole('textbox', { name: 'Weight' })).not.toBeInTheDocument();
		await fireEvent.click(screen.getByRole('button', { name: /log set 2/i }));
		expect(onSubmit).toHaveBeenLastCalledWith(
			expect.objectContaining({ displayWeightG: 0, reps: 15 })
		);

		await fireEvent.click(screen.getByRole('button', { name: '+ Weight' }));
		await fireEvent.input(screen.getByRole('textbox', { name: 'Weight' }), {
			target: { value: '10' }
		});
		await fireEvent.click(screen.getByRole('button', { name: /log set 2/i }));
		expect(onSubmit).toHaveBeenLastCalledWith(
			expect.objectContaining({
				loadType: 'bodyweight_plus_weight',
				displayWeightG: 10_000,
				reps: 15
			})
		);
	});
});

describe('correcting a set', () => {
	test('offers delete only when the set can be deleted', async () => {
		const onDelete = vi.fn(async () => {});
		render(SetLogger, {
			...base,
			suggestion: { weightG: null, reps: null, durationSeconds: null, sides: null },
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

describe('one side at a time', () => {
	const curl = { ...base, id: 'curl', loadType: 'dumbbell_per_hand', unilateral: true };

	test('logs a different weight and reps for each side', async () => {
		const onSubmit = vi.fn(async () => {});
		render(SetLogger, {
			...curl,
			suggestion: {
				weightG: 10_000,
				reps: 10,
				durationSeconds: null,
				sides: {
					right: { weightG: 10_000, reps: 10, durationSeconds: null },
					left: { weightG: 5_000, reps: 12, durationSeconds: null }
				}
			},
			onSubmit
		});
		expect(screen.getByRole('textbox', { name: 'Right weight' })).toHaveValue('10');
		expect(screen.getByRole('textbox', { name: 'Left weight' })).toHaveValue('5');
		await fireEvent.click(screen.getByRole('button', { name: 'More left reps' }));
		await fireEvent.click(screen.getByRole('button', { name: /log set 2/i }));

		expect(onSubmit).toHaveBeenCalledWith(
			expect.objectContaining({
				displayWeightG: 10_000,
				reps: 10,
				sides: {
					right: { weightG: 10_000, reps: 10, durationSeconds: null },
					left: { weightG: 5_000, reps: 13, durationSeconds: null }
				}
			})
		);
	});

	test('starts both sides from the same values the first time', async () => {
		const onSubmit = vi.fn(async () => {});
		render(SetLogger, {
			...curl,
			suggestion: { weightG: 8_000, reps: 12, durationSeconds: null, sides: null },
			onSubmit
		});
		expect(screen.getByRole('textbox', { name: 'Right weight' })).toHaveValue('8');
		expect(screen.getByRole('textbox', { name: 'Left reps' })).toHaveValue('12');
	});
});
