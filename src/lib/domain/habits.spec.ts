import { describe, expect, it } from 'vitest';
import { habitStats, localDay, shiftDay, type HabitHistory } from './habits';

const habit: HabitHistory = {
	id: 'walk',
	name: 'Walk',
	schedules: [{ startsOn: '2026-03-06', weekdays: '12345', archived: 0 }],
	checkins: ['2026-03-06', '2026-03-09']
};

describe('habit streaks', () => {
	it('skips weekends and gives the owner the whole of today to finish', () => {
		const stats = habitStats(habit, '2026-03-10');
		expect(stats).toMatchObject({
			current: 2,
			best: 2,
			total: 2,
			recentDue: 3,
			recentDone: 2,
			due: true,
			done: false
		});
		expect(stats.status('2026-03-05')).toBe('off');
		expect(stats.status('2026-03-08')).toBe('off');
		expect(stats.status('2026-03-10')).toBe('due');
		expect(stats.status('2026-03-11')).toBe('upcoming');
	});

	it('breaks on a missed day, preserves the record and recalculates after corrections', () => {
		const today = '2026-03-11';
		expect(habitStats(habit, today)).toMatchObject({ current: 0, best: 2 });
		const checkins = [...habit.checkins, today];
		expect(habitStats({ ...habit, checkins }, today)).toMatchObject({ current: 1, best: 2 });
		expect(habitStats({ ...habit, checkins: [...checkins, '2026-03-10'] }, today)).toMatchObject({
			current: 4,
			best: 4
		});
	});

	it('uses the original schedule for past days and skips archived days', () => {
		const schedules = [
			...habit.schedules,
			{ startsOn: '2026-03-09', weekdays: '6', archived: 0 },
			{ startsOn: '2026-03-14', weekdays: '6', archived: 1 },
			{ startsOn: '2026-04-04', weekdays: '6', archived: 0 }
		];
		const stats = habitStats({ ...habit, schedules }, '2026-04-04');
		expect(stats).toMatchObject({ current: 2, recentDue: 3, recentDone: 2 });
		expect(stats.status('2026-03-09')).toBe('done');
		expect(stats.status('2026-03-14')).toBe('off');
		expect(habitStats({ ...habit, schedules }, '2026-04-05')).toMatchObject({
			current: 0,
			recentDue: 2,
			recentDone: 1
		});
	});

	it('follows local midnight across daylight saving and leap years', () => {
		expect(localDay('America/New_York', Date.parse('2026-03-09T03:59Z'))).toBe('2026-03-08');
		expect(localDay('America/New_York', Date.parse('2026-03-09T04:00Z'))).toBe('2026-03-09');
		expect(shiftDay('2024-03-01', -1)).toBe('2024-02-29');
	});
});
