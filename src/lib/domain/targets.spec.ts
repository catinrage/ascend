import { describe, expect, it } from 'vitest';
import { setMeetsTarget } from './targets';

const reps = { minReps: 8, maxReps: 12, durationSeconds: null };
const hold = { minReps: null, maxReps: null, durationSeconds: 30 };

describe('setMeetsTarget', () => {
	it('meets a rep target at or above the bottom of the range', () => {
		expect(setMeetsTarget({ reps: 8, durationSeconds: null, bouts: null }, reps)).toBe(true);
		expect(setMeetsTarget({ reps: 7, durationSeconds: null, bouts: null }, reps)).toBe(false);
	});

	it('meets a time target only when held long enough in one go', () => {
		expect(setMeetsTarget({ reps: null, durationSeconds: 32, bouts: null }, hold)).toBe(true);
		expect(setMeetsTarget({ reps: null, durationSeconds: 20, bouts: null }, hold)).toBe(false);
		expect(setMeetsTarget({ reps: null, durationSeconds: 30, bouts: [10, 10, 10] }, hold)).toBe(
			false
		);
	});

	it('never counts a rest-paused set as meeting its reps', () => {
		expect(setMeetsTarget({ reps: 10, durationSeconds: null, bouts: [5, 3, 2] }, reps)).toBe(false);
	});

	it('has no verdict without a target or when the kind of amount differs', () => {
		expect(setMeetsTarget({ reps: 8, durationSeconds: null, bouts: null }, null)).toBeNull();
		expect(setMeetsTarget({ reps: 8, durationSeconds: null, bouts: null }, hold)).toBeNull();
	});
});
