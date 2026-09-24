import { describe, expect, it } from 'vitest';
import { nextScheduledDay, resolveWeeklyDay } from './schedule';

// Saturday = 6, Sunday = 0, Tuesday = 2, Wednesday = 3.
const slots = [
	{ planDayId: 'day-1', weekday: 6 },
	{ planDayId: 'day-2', weekday: 0 },
	{ planDayId: 'day-3', weekday: 2 },
	{ planDayId: 'day-4', weekday: 3 }
];

describe('weekly schedule', () => {
	it("finds the day mapped to today's weekday", () => {
		expect(resolveWeeklyDay(slots, 6)).toBe('day-1');
		expect(resolveWeeklyDay(slots, 1)).toBeNull();
	});

	it('finds the next training day after a rest day, wrapping into next week', () => {
		expect(nextScheduledDay(slots, 1)).toEqual({ planDayId: 'day-3', weekday: 2, daysAway: 1 });
		expect(nextScheduledDay(slots, 4)).toEqual({ planDayId: 'day-1', weekday: 6, daysAway: 2 });
	});

	it('looks past today even when today is a training day', () => {
		expect(nextScheduledDay(slots, 6)).toEqual({ planDayId: 'day-2', weekday: 0, daysAway: 1 });
	});

	it('has no next day without any scheduled weekdays', () => {
		expect(nextScheduledDay([], 3)).toBeNull();
	});
});
