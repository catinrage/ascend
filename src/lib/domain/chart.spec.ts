import { describe, expect, it } from 'vitest';
import { chartDomain, xPercent, yPercent } from './chart';

describe('chartDomain', () => {
	it('pads the observed range so extremes do not touch the edges', () => {
		expect(chartDomain([80, 90])).toEqual({ min: 79, max: 91 });
	});

	it('opens a flat series into a visible band', () => {
		expect(chartDomain([82.4, 82.4])).toEqual({ min: 81.4, max: 83.4 });
	});

	it('keeps a zero baseline when requested', () => {
		expect(chartDomain([0, 1200, 2400], { zeroBaseline: true })).toEqual({ min: 0, max: 2400 });
	});

	it('ignores missing values and falls back for empty input', () => {
		expect(chartDomain([null, 10, null, 20])).toEqual({ min: 9, max: 21 });
		expect(chartDomain([])).toEqual({ min: 0, max: 1 });
	});
});

describe('chart positions', () => {
	it('maps values into top-down SVG percentages', () => {
		expect(yPercent(79, { min: 79, max: 91 })).toBe(100);
		expect(yPercent(91, { min: 79, max: 91 })).toBe(0);
	});

	it('spreads points across the width and centres a single point', () => {
		expect(xPercent(0, 5)).toBe(0);
		expect(xPercent(4, 5)).toBe(100);
		expect(xPercent(0, 1)).toBe(50);
	});
});
