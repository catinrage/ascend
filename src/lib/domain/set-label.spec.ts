import { describe, expect, it } from 'vitest';
import { setLabel, targetLabel } from './set-label';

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
