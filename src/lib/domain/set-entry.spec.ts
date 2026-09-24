import { describe, expect, it } from 'vitest';
import {
	longestBout,
	parseSetEntry,
	setEntryInputValue,
	type SetEntry,
	type SetMeasure
} from './set-entry';

describe('parseSetEntry', () => {
	it('reads a single amount as one unbroken set', () => {
		expect(parseSetEntry('10', 'reps')).toEqual({ total: 10, bouts: null });
		expect(parseSetEntry('1:30', 'duration')).toEqual({ total: 90, bouts: null });
	});

	it('reads a set broken into bouts with pluses', () => {
		expect(parseSetEntry('10+10+10', 'duration')).toEqual({ total: 30, bouts: [10, 10, 10] });
		expect(parseSetEntry(' 5 + 3 + 2 ', 'reps')).toEqual({ total: 10, bouts: [5, 3, 2] });
		expect(parseSetEntry('1:00+30', 'duration')).toEqual({ total: 90, bouts: [60, 30] });
	});

	it('rejects empty, malformed and fractional entries', () => {
		expect(parseSetEntry('', 'reps')).toBeNull();
		expect(parseSetEntry('10+', 'reps')).toBeNull();
		expect(parseSetEntry('5+abc', 'duration')).toBeNull();
		expect(parseSetEntry('2.5', 'reps')).toBeNull();
		expect(parseSetEntry('0', 'reps')).toBeNull();
	});

	it('accepts the number a type="number" input binds', () => {
		expect(parseSetEntry(12, 'reps')).toEqual({ total: 12, bouts: null });
	});
});

describe('setEntryInputValue', () => {
	it('round-trips through parseSetEntry', () => {
		const cases: (SetEntry & { measure: SetMeasure })[] = [
			{ total: 10, bouts: null, measure: 'reps' },
			{ total: 30, bouts: [10, 10, 10], measure: 'duration' },
			{ total: 90, bouts: [60, 30], measure: 'duration' }
		];
		for (const { measure, ...entry } of cases) {
			expect(parseSetEntry(setEntryInputValue(entry, measure), measure)).toEqual({
				total: entry.total,
				bouts: entry.bouts
			});
		}
	});
});

describe('longestBout', () => {
	it('is the longest unbroken part of a timed set', () => {
		expect(longestBout({ durationSeconds: 30, bouts: [10, 12, 8] })).toBe(12);
		expect(longestBout({ durationSeconds: 45, bouts: null })).toBe(45);
		expect(longestBout({ durationSeconds: null, bouts: null })).toBe(0);
	});
});
