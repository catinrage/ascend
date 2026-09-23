import { describe, expect, it } from 'vitest';
import { parseDecimal } from './numbers';

describe('parseDecimal', () => {
	it('accepts the number that a type="number" input binds', () => {
		expect(parseDecimal(82.4)).toBe(82.4);
	});

	it('accepts a decimal comma typed into a text input', () => {
		expect(parseDecimal(' 82,4 ')).toBe(82.4);
	});

	it('treats empty input as no value', () => {
		expect(parseDecimal('')).toBeNull();
		expect(parseDecimal('   ')).toBeNull();
		expect(parseDecimal(null)).toBeNull();
		expect(parseDecimal(undefined)).toBeNull();
	});

	it('rejects values that are not finite numbers', () => {
		expect(parseDecimal('abc')).toBeNull();
		expect(parseDecimal(Number.NaN)).toBeNull();
		expect(parseDecimal(Number.POSITIVE_INFINITY)).toBeNull();
	});
});
