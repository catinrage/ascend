import { describe, expect, it } from 'vitest';
import { setLabel, setParts, targetLabel } from './set-label';

describe('setLabel', () => {
	it('shows load and reps for counted sets', () => {
		expect(setLabel({ reps: 10, durationSeconds: null, displayWeightG: 80_000 })).toBe(
			'80.0 kg × 10'
		);
	});

	it('shows only the reps for unloaded counted sets', () => {
		expect(setLabel({ reps: 12, durationSeconds: null, displayWeightG: 0 })).toBe('12 reps');
		expect(setLabel({ reps: 10, durationSeconds: null, displayWeightG: null, bouts: [6, 4] })).toBe(
			'6+4 reps'
		);
	});

	it('shows only the time for unloaded timed sets', () => {
		expect(setLabel({ reps: null, durationSeconds: 45, displayWeightG: 0 })).toBe('45 s');
	});

	it('shows added load with the time for weighted holds', () => {
		expect(setLabel({ reps: null, durationSeconds: 90, displayWeightG: 10_000 })).toBe(
			'10.0 kg · 1:30'
		);
	});
});

describe('setLabel for broken sets', () => {
	it('shows the bouts of a broken timed set', () => {
		expect(
			setLabel({ reps: null, durationSeconds: 30, displayWeightG: 0, bouts: [10, 10, 10] })
		).toBe('10+10+10 s');
		expect(setLabel({ reps: null, durationSeconds: 90, displayWeightG: 0, bouts: [60, 30] })).toBe(
			'1 min + 30 s'
		);
	});

	it('shows the bouts of a rest-paused rep set', () => {
		expect(
			setLabel({ reps: 10, durationSeconds: null, displayWeightG: 20_000, bouts: [5, 3, 2] })
		).toBe('20.0 kg × 5+3+2');
	});
});

describe('targetLabel', () => {
	it('shows a rep range or single rep count', () => {
		expect(targetLabel({ setCount: 4, minReps: 8, maxReps: 10, durationSeconds: null })).toBe(
			'4 × 8–10'
		);
		expect(targetLabel({ setCount: 3, minReps: 5, maxReps: 5, durationSeconds: null })).toBe(
			'3 × 5'
		);
	});

	it('shows the time per set for timed targets', () => {
		expect(targetLabel({ setCount: 3, minReps: null, maxReps: null, durationSeconds: 45 })).toBe(
			'3 × 45 s'
		);
	});

	it('shows a dash when the amount is missing', () => {
		expect(targetLabel({ setCount: 3, minReps: null, maxReps: null, durationSeconds: null })).toBe(
			'3 × —'
		);
	});
});

describe('setParts', () => {
	it('splits a loaded set into its load and reps', () => {
		expect(setParts({ reps: 14, durationSeconds: null, displayWeightG: 12_500 })).toEqual({
			load: '12.5 kg',
			amount: '× 14'
		});
		expect(
			setParts({ reps: 10, durationSeconds: null, displayWeightG: 15_000, bouts: [5, 3, 2] })
		).toEqual({ load: '15 kg', amount: '× 5+3+2' });
	});

	it('names what an unloaded set counts', () => {
		expect(setParts({ reps: 12, durationSeconds: null, displayWeightG: 0 })).toEqual({
			load: null,
			amount: '12 reps'
		});
		expect(setParts({ reps: null, durationSeconds: 45, displayWeightG: null })).toEqual({
			load: null,
			amount: '45 s'
		});
	});

	it('shows assistance as weight taken off', () => {
		expect(
			setParts({ reps: 8, durationSeconds: null, displayWeightG: 20_000, assisted: true })
		).toEqual({ load: '−20 kg', amount: '× 8' });
		expect(
			setLabel({ reps: 8, durationSeconds: null, displayWeightG: 20_000, assisted: true })
		).toBe('−20.0 kg × 8');
		// No assistance left: a full bodyweight set.
		expect(setLabel({ reps: 8, durationSeconds: null, displayWeightG: 0, assisted: true })).toBe(
			'8 reps'
		);
	});
});

describe('one-sided sets', () => {
	const curl = {
		reps: 10,
		durationSeconds: null,
		displayWeightG: 10_000,
		sides: {
			right: { weightG: 10_000, reps: 10, durationSeconds: null },
			left: { weightG: 5_000, reps: 12, durationSeconds: null }
		}
	};

	it('shows each side, right first', () => {
		expect(setLabel(curl)).toBe('R 10.0 kg × 10 · L 5.0 kg × 12');
	});

	it('splits each side into load and amount for tight spaces', () => {
		expect(setParts(curl)).toEqual({ load: 'R 10 · L 5 kg', amount: '× 10 · 12' });
	});

	it('shows unloaded sides with their amount', () => {
		const sidePlank = {
			reps: null,
			durationSeconds: 45,
			displayWeightG: 0,
			sides: {
				right: { weightG: 0, reps: null, durationSeconds: 45 },
				left: { weightG: 0, reps: null, durationSeconds: 30 }
			}
		};
		expect(setLabel(sidePlank)).toBe('R 45 s · L 30 s');
		expect(setParts(sidePlank)).toEqual({ load: null, amount: 'R 45 s · L 30 s' });
	});
});
