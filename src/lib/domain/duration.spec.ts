import { describe, expect, it } from 'vitest';
import { durationInputValue, formatDuration, parseDuration } from './duration';

describe('parseDuration', () => {
	it('reads a plain number as seconds', () => {
		expect(parseDuration('45')).toBe(45);
		expect(parseDuration(45)).toBe(45);
	});

	it('reads minutes and seconds written as m:ss', () => {
		expect(parseDuration('1:30')).toBe(90);
		expect(parseDuration(' 2:05 ')).toBe(125);
		expect(parseDuration('1:05:00')).toBe(3900);
	});

	it('reads short unit forms', () => {
		expect(parseDuration('90s')).toBe(90);
		expect(parseDuration('2m')).toBe(120);
		expect(parseDuration('2 min')).toBe(120);
		expect(parseDuration('1m 30s')).toBe(90);
	});

	it('treats empty input as no value', () => {
		expect(parseDuration('')).toBeNull();
		expect(parseDuration('  ')).toBeNull();
		expect(parseDuration(null)).toBeNull();
		expect(parseDuration(undefined)).toBeNull();
	});

	it('rejects malformed or non-positive times', () => {
		expect(parseDuration('abc')).toBeNull();
		expect(parseDuration('1:75')).toBeNull();
		expect(parseDuration('0')).toBeNull();
		expect(parseDuration('-5')).toBeNull();
		expect(parseDuration('1.5')).toBeNull();
	});
});

describe('formatDuration', () => {
	it('shows short holds in seconds', () => {
		expect(formatDuration(45)).toBe('45 s');
	});

	it('shows whole minutes as minutes', () => {
		expect(formatDuration(120)).toBe('2 min');
	});

	it('shows other times as a clock', () => {
		expect(formatDuration(90)).toBe('1:30');
		expect(formatDuration(3905)).toBe('1:05:05');
	});
});

describe('durationInputValue', () => {
	it('round-trips through parseDuration', () => {
		for (const seconds of [5, 45, 60, 90, 600, 3905]) {
			expect(parseDuration(durationInputValue(seconds))).toBe(seconds);
		}
	});
});
