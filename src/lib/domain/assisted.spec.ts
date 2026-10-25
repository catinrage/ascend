import { describe, expect, it } from 'vitest';
import { isAssisted, isStrongerWeight, setLoadColumns } from './assisted';

describe('assisted exercises', () => {
	it('recognises the assisted load type', () => {
		expect(isAssisted('bodyweight_assisted')).toBe(true);
		expect(isAssisted('machine_stack')).toBe(false);
		expect(isAssisted(null)).toBe(false);
	});

	it('stores assistance apart from the load that counts toward volume', () => {
		expect(setLoadColumns('bodyweight_assisted', 20_000)).toEqual({
			displayWeightG: 20_000,
			normalizedExternalWeightG: null,
			assistanceWeightG: 20_000
		});
		expect(setLoadColumns('machine_stack', 20_000)).toEqual({
			displayWeightG: 20_000,
			normalizedExternalWeightG: 20_000,
			assistanceWeightG: null
		});
	});

	it('counts less assistance as the stronger set', () => {
		expect(isStrongerWeight(15_000, 20_000, true)).toBe(true);
		expect(isStrongerWeight(15_000, 20_000, false)).toBe(false);
	});
});
