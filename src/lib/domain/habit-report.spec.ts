import { describe, it, expect } from 'vitest';
import { defaults, type HabitConfig, type HabitAlerts } from '$lib/schemas/habits';
import { habitStats, shiftDay, autoProgress, entryProgress, type HabitHistory } from './habits';
import { habitReport } from './habit-report';
import { reminders } from './habit-reminders';
import { widgetDays } from './habit-widget';

const monday = '2026-03-02';
const day = (n: number) => shiftDay(monday, n);
function habit(config: Partial<HabitConfig> = {}, checkins: number[] = []): HabitHistory {
	return {
		id: 'one',
		name: 'Walk',
		schedules: [
			{ startsOn: monday, archived: 0, weekdays: '1234560', config: { ...defaults, ...config } }
		],
		checkins: checkins.map(day)
	};
}
describe('habit rewards and progress', () => {
	it('shows pending widget check-ins first and does not project completions into tomorrow', () => {
		const completed = habit({}, [0, 1]);
		completed.schedules[0].weekdays = '12';
		const avoidance = habit({ kind: 'avoid' });
		avoidance.entries = { [day(1)]: { slips: 1, trigger: 'Private note' } };
		const stats = [completed, avoidance, habit({}, [0]), habit({ vacationUntil: day(2) })].map(
			(h, i) => habitStats({ ...h, id: String(i) }, day(1))
		);
		const days = widgetDays(stats, day(1), false);
		expect(Object.keys(days)).toHaveLength(14);
		expect(days[day(1)]).toMatchObject({
			total: 3,
			done: 1,
			rows: [
				{ id: '2', streak: 1, done: false },
				{ id: '0', streak: 2, done: true },
				{ id: '1', slip: true, avoid: true }
			]
		});
		expect(days[day(2)]).toMatchObject({
			total: 2,
			done: 0,
			rows: [
				{ id: '1', slip: false },
				{ id: '2', streak: 0 }
			]
		});
		expect(JSON.stringify(days)).not.toContain('Private note');
		expect(widgetDays(stats, day(1), true)).toEqual({});
	});

	it('counts all habits even when the widget only has room for three', () => {
		const rows = Array.from({ length: 5 }, (_, i) =>
			habitStats({ ...habit(), id: String(i) }, monday)
		);
		expect(widgetDays(rows, monday, false)[monday]).toMatchObject({
			total: 5,
			rows: [{ id: '0' }, { id: '1' }, { id: '2' }]
		});
	});
	it('separates clean days, unlogged days and explicit slips and resets immediately', () => {
		const h = habit({ kind: 'avoid', remindAt: '20:00' }, [0, 1, 3]);
		h.entries = { [day(4)]: { slips: 2, trigger: 'After dinner' } };
		const stats = habitStats(h, day(4));
		expect(stats).toMatchObject({
			cleanDays: 3,
			unlogged: 1,
			current: 0,
			best: 2,
			recentSlips: 2,
			slipDays: [day(4)]
		});
		expect(stats.status(day(2))).toBe('unlogged');
		expect(stats.status(day(4))).toBe('slip');
		expect(habitReport([stats], day(4)).perfect).toBe(3);
		expect(
			reminders(
				[stats],
				{ timeZone: 'UTC', enabled: true, morning: '', evening: '', risk: '22:00' },
				day(4)
			)
		).toEqual([]);
		h.checkins.push(day(5));
		expect(habitStats(h, day(5)).current).toBe(1);
	});
	it('replays a perfect week, challenge, milestones and XP without duplicate rewards', () => {
		const history = habit({ challenge: 7 }, [0, 1, 2, 3, 4, 5, 6, 6]);
		const stats = habitStats(history, day(6));
		const report = habitReport([stats], day(6));
		expect(report).toMatchObject({
			total: 7,
			perfect: 7,
			longest: 7,
			weeks: 1,
			xp: 70 + 105 + 50 + 400
		});
		expect(stats).toMatchObject({ freezes: 1, challengeDay: day(6), best: 7 });
		expect(report.badges.filter((b) => b.unlockedAt)).toHaveLength(4);
		history.checkins.splice(2, 1);
		expect(habitReport([habitStats(history, day(6))], day(6))).toMatchObject({
			weeks: 0,
			perfect: 6
		});
	});
	it('protects streaks without giving credit for recovery or vacation and caps freezes', () => {
		const h = habit(
			{},
			Array.from({ length: 21 }, (_, i) => i)
		);
		expect(habitStats(h, day(21)).freezes).toBe(2);
		h.entries = { [day(21)]: { reason: 'Freeze' }, [day(22)]: { reason: 'Recovery' } };
		h.schedules.push({
			startsOn: day(23),
			weekdays: '1234560',
			archived: 0,
			config: { ...defaults, vacationUntil: day(25) }
		});
		expect(habitStats(h, day(26))).toMatchObject({ current: 21, total: 21, freezes: 1, due: true });
		expect(habitStats(h, day(24)).due).toBe(false);
	});
	it('settles weekly goals at Monday midnight even after a Sunday check-in', () => {
		const h = habit({ kind: 'frequency', target: 3 }, [1, 6]);
		expect(habitStats(h, day(6)).current).toBe(2);
		expect(habitStats(h, day(7))).toMatchObject({ current: 0, recentDue: 4, recentDone: 2 });
		h.checkins.push(day(4));
		expect(habitStats(h, day(7))).toMatchObject({ current: 3, weekCount: 0 });
		h.checkins.push(day(2));
		expect(habitStats(h, day(5)).due).toBe(false);
	});
	it('credits complete checklists and in-range values only', () => {
		const checklist = { ...defaults, kind: 'checklist' as const, items: ['Read', 'Move'] };
		expect(entryProgress(checklist, { items: [0, 0] })).toBe(false);
		expect(entryProgress(checklist, { items: [0, 1] })).toBe(true);
		const history = habit({ kind: 'range', target: 7, max: 9, minimum: 4 });
		history.entries = { [day(0)]: { value: 4 }, [day(1)]: { value: 10 }, [day(2)]: { value: 7.5 } };
		const stats = habitStats(history, day(2));
		expect(stats.total).toBe(1);
		expect(stats.status(day(0))).toBe('partial');
	});
	it('evaluates calories only after midnight with actual intake and a budget', () => {
		const c = { ...defaults, kind: 'auto' as const, source: 'calories' as const };
		const activity = { calories: 1590, calorieTarget: 1600 };
		expect(autoProgress(c, activity, true).done).toBe(false);
		expect(autoProgress(c, { calorieTarget: 1600 }, false).done).toBe(false);
		expect(autoProgress(c, activity, false).done).toBe(true);
		expect(autoProgress(c, { ...activity, calories: 1700 }, false).done).toBe(false);
		expect(
			autoProgress({ ...c, source: 'protein' }, { protein: 101, proteinTarget: 100 }, true).done
		).toBe(true);
	});
	it('omits alerts for completed or paused habits and offers quick actions only for simple habits', () => {
		const prefs: HabitAlerts = {
			timeZone: 'UTC',
			enabled: true,
			morning: '07:30',
			evening: '20:00',
			risk: '22:00'
		};
		const h = habit({ routine: 'Morning', remindAt: '08:15' }, [0]);
		expect(reminders([habitStats(h, day(1))], prefs, day(1)).map((a) => a.time)).toEqual([
			'08:15',
			'07:30',
			'22:00'
		]);
		expect(reminders([habitStats(h, day(0))], prefs, day(0))).toEqual([]);
		const counter = habitStats(habit({ kind: 'counter', remindAt: '09:10' }), day(0));
		expect(reminders([counter], prefs, day(0))[0].canCheck).toBe(false);
		expect(reminders([counter], { ...prefs, enabled: false }, day(0))).toEqual([]);
	});
});
