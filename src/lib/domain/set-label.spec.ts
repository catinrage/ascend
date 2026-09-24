import { describe, expect, it } from 'vitest';
import { setLabel, targetLabel } from './set-label';

describe('setLabel', () => {
	it('shows load and reps for counted sets', () => {
		expect(setLabel({ reps: 10, durationSeconds: null, displayWeightG: 80_000 })).toBe(
			'80.0 kg × 10'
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
