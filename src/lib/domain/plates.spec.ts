import { describe, expect, it } from 'vitest';
import { calculatePlatesWithInventory } from './plates';

describe('calculatePlatesWithInventory', () => {
	it('uses an exact loading without exceeding available plate pairs', () => {
		const result = calculatePlatesWithInventory(85_000, 20_000, [
			{ weightG: 20_000, availablePairs: 1 },
			{ weightG: 10_000, availablePairs: 2 },
			{ weightG: 2_500, availablePairs: 2 }
		]);

		expect(result).toEqual({
			perSide: [20_000, 10_000, 2_500],
			perSideG: 32_500,
			achievable: true,
			remainderG: 0
		});
	});

	it('reports an unachievable target when the required pair is unavailable', () => {
		const result = calculatePlatesWithInventory(60_000, 20_000, [
			{ weightG: 20_000, availablePairs: 0 },
			{ weightG: 10_000, availablePairs: 1 }
		]);

		expect(result.achievable).toBe(false);
		expect(result.remainderG).toBe(40_000);
	});
});
