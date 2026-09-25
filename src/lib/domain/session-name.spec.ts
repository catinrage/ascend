import { describe, expect, it } from 'vitest';
import { daysAgoLabel, sessionName } from './session-name';

describe('sessionName', () => {
	it('names a gym workout after its plan day', () => {
		expect(sessionName({ kind: 'gym', dayTitle: 'Back + Biceps', dayName: 'Day 1' })).toBe(
			'Back + Biceps'
		);
		expect(sessionName({ kind: 'gym', dayTitle: null, dayName: 'Day 1' })).toBe('Day 1');
		expect(sessionName({ kind: 'gym', dayTitle: null, dayName: null })).toBe('Workout');
	});

	it('calls a workout outside the plan a home workout', () => {
		expect(sessionName({ kind: 'home', dayTitle: null, dayName: null })).toBe('Home workout');
	});
});

describe('daysAgoLabel', () => {
	const monday = new Date(2026, 8, 28, 8, 0).getTime();

	it('counts calendar days, so late last night is yesterday', () => {
		expect(daysAgoLabel(new Date(2026, 8, 28, 0, 5).getTime(), monday)).toBe('today');
		expect(daysAgoLabel(new Date(2026, 8, 27, 23, 55).getTime(), monday)).toBe('yesterday');
		expect(daysAgoLabel(new Date(2026, 8, 25, 9, 0).getTime(), monday)).toBe('3 days ago');
	});
});
