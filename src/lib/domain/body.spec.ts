import { describe, expect, it } from 'vitest';
import { dailyAverages, sevenDayAverage } from './body';

const at = (day: number, hour: number) => new Date(2026, 8, day, hour, 0).getTime();

describe('dailyAverages', () => {
	it('averages the weigh-ins of each calendar day, oldest first', () => {
		const days = dailyAverages([
			{ measuredAt: at(25, 21), weightG: 83_400 },
			{ measuredAt: at(24, 7), weightG: 82_000 },
			{ measuredAt: at(25, 7), weightG: 82_600 },
			{ measuredAt: at(25, 13), weightG: 83_000 }
		]);

		expect(days).toEqual([
			{ measuredAt: at(24, 7), weightG: 82_000, count: 1 },
			{ measuredAt: at(25, 21), weightG: 83_000, count: 3 }
		]);
	});
});

describe('sevenDayAverage', () => {
	it('counts each day once however often it was weighed', () => {
		const average = sevenDayAverage(
			[
				{ measuredAt: at(24, 7), weightG: 82_000 },
				{ measuredAt: at(25, 7), weightG: 84_000 },
				{ measuredAt: at(25, 12), weightG: 84_000 },
				{ measuredAt: at(25, 20), weightG: 84_000 }
			],
			at(25, 22)
		);

		expect(average).toBe(83_000);
	});
});
