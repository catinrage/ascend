import { describe, expect, it } from 'vitest';
import { addToBests, emptyBests, newRecords, recordsInOrder, type RecordSet } from './records';

const loaded = { assisted: false };
const set = (displayWeightG: number, reps: number, type = 'working'): RecordSet => ({
	type,
	displayWeightG,
	reps,
	durationSeconds: null
});
const bestsOf = (sets: RecordSet[], options = loaded) => {
	const bests = emptyBests();
	for (const item of sets) addToBests(bests, item, options);
	return bests;
};

describe('newRecords', () => {
	it('finds nothing to beat the first time an exercise is done', () => {
		expect(newRecords(emptyBests(), set(60_000, 8), loaded)).toEqual([]);
	});

	it('calls a heavier set the heaviest yet', () => {
		const bests = bestsOf([set(60_000, 8)]);
		expect(newRecords(bests, set(62_500, 5), loaded).map((record) => record.label)).toEqual([
			'Heaviest yet'
		]);
	});

	it('calls more reps at the same weight a better estimated 1RM', () => {
		const bests = bestsOf([set(60_000, 8)]);
		expect(newRecords(bests, set(60_000, 10), loaded)[0].kind).toBe('e1rm');
		expect(newRecords(bests, set(60_000, 8), loaded)).toEqual([]);
	});

	it('ignores warm-ups both as attempts and as bests', () => {
		const bests = bestsOf([set(100_000, 5, 'warmup'), set(60_000, 8)]);
		expect(newRecords(bests, set(70_000, 8), loaded)[0].kind).toBe('weight');
		expect(newRecords(bests, set(120_000, 1, 'warmup'), loaded)).toEqual([]);
	});

	it('counts less assistance as the record on assisted machines', () => {
		const assisted = { assisted: true };
		const bests = bestsOf([set(30_000, 8)], assisted);
		expect(newRecords(bests, set(25_000, 6), assisted)[0].label).toBe('Least assistance yet');
		expect(newRecords(bests, set(30_000, 10), assisted)[0].kind).toBe('reps');
		expect(newRecords(bests, set(35_000, 12), assisted)).toEqual([]);
	});

	it('counts the longest hold for timed sets', () => {
		const plank = (durationSeconds: number): RecordSet => ({
			displayWeightG: 0,
			reps: null,
			durationSeconds
		});
		const bests = bestsOf([plank(60)]);
		expect(newRecords(bests, plank(75), loaded)[0].kind).toBe('duration');
	});

	it('compares each side of a one-sided set with that side', () => {
		const curl = (rightG: number, leftG: number): RecordSet => ({
			displayWeightG: rightG,
			reps: 10,
			durationSeconds: null,
			sides: {
				right: { weightG: rightG, reps: 10, durationSeconds: null },
				left: { weightG: leftG, reps: 10, durationSeconds: null }
			}
		});
		const bests = bestsOf([curl(10_000, 5_000)]);
		// The left arm moving up to 6 kg is its own record, though the right lifts more.
		expect(newRecords(bests, curl(10_000, 6_000), loaded).map((record) => record.label)).toEqual([
			'Left · Heaviest yet'
		]);
	});
});

describe('recordsInOrder', () => {
	it('lets each set beat the ones before it', () => {
		const before = bestsOf([set(60_000, 8)]);
		const records = recordsInOrder(
			before,
			[set(62_500, 8), set(62_500, 8), set(65_000, 6)],
			loaded
		);
		expect(records.map((items) => items.map((record) => record.kind))).toEqual([
			['weight'],
			[],
			['weight']
		]);
	});
});
