import { describe, expect, it } from 'vitest';
import {
	achievements,
	levelFor,
	liftOf,
	localTime,
	weekOf,
	XP,
	type AchievementExercise,
	type AchievementSession,
	type AchievementSet
} from './achievements';

const DAY = 86_400_000;
// Monday 6 January 2025, 10:00 UTC.
const MONDAY = Date.UTC(2025, 0, 6, 10);

const set = (displayWeightG: number, reps: number, type = 'working'): AchievementSet => ({
	type,
	displayWeightG,
	reps,
	durationSeconds: null
});

const exercise = (
	name: string,
	sets: AchievementSet[],
	options: Partial<AchievementExercise> = {}
): AchievementExercise => ({
	exerciseId: name,
	name,
	loadType: 'barbell',
	isSkipped: false,
	sets,
	...options
});

let id = 0;
const session = (
	at: number,
	exercises: AchievementExercise[] = [exercise('Leg Press', [set(100_000, 10)])],
	options: Partial<AchievementSession> = {}
): AchievementSession => ({
	id: `s${++id}`,
	kind: 'gym',
	startedAt: at,
	endedAt: at + 3_600_000,
	planDayId: null,
	warmedUp: false,
	bodyWeightG: null,
	exercises,
	...options
});

const run = (
	sessions: AchievementSession[],
	options: Partial<Parameters<typeof achievements>[0]> = {}
) =>
	achievements({
		sessions,
		weighIns: [],
		weeklyTarget: 3,
		timeZone: 'UTC',
		now: (sessions.at(-1)?.startedAt ?? MONDAY) + DAY,
		...options
	});

const badge = (result: ReturnType<typeof achievements>, badgeId: string) =>
	result.badges.find((item) => item.id === badgeId)!;

describe('levelFor', () => {
	it('needs more XP for each level', () => {
		expect(levelFor(0)).toMatchObject({
			level: 1,
			title: 'Rookie',
			xpIntoLevel: 0,
			xpForNext: 100
		});
		expect(levelFor(99).level).toBe(1);
		expect(levelFor(100).level).toBe(2);
		expect(levelFor(300)).toMatchObject({ level: 3, xpIntoLevel: 0, xpForNext: 300 });
		expect(levelFor(1000)).toMatchObject({ level: 5, title: 'Regular' });
	});
});

describe('liftOf', () => {
	it('knows the barbell lifts but not their lighter variations', () => {
		expect(liftOf('Barbell Bench Press - Medium Grip', 'barbell')).toBe('bench');
		expect(liftOf('Barbell Incline Bench Press - Medium Grip', 'barbell')).toBeNull();
		expect(liftOf('Dumbbell Bench Press', 'dumbbell_per_hand')).toBeNull();
		expect(liftOf('Barbell Full Squat', 'barbell')).toBe('squat');
		expect(liftOf('Barbell Hack Squat', 'barbell')).toBeNull();
		expect(liftOf('Barbell Deadlift', 'barbell')).toBe('deadlift');
		expect(liftOf('Romanian Deadlift', 'barbell')).toBeNull();
	});
});

describe('localTime', () => {
	it('uses the given time zone for the day and hour', () => {
		// 22:00 UTC on Sunday is 01:30 on Monday in Tehran.
		const at = Date.UTC(2025, 0, 5, 22);
		expect(localTime(at, 'UTC').hour).toBe(22);
		expect(localTime(at, 'Asia/Tehran')).toMatchObject({ hour: 1 });
		expect(weekOf(localTime(at, 'Asia/Tehran').day)).toBe(weekOf(localTime(MONDAY, 'UTC').day));
		expect(weekOf(localTime(at, 'UTC').day)).toBe(weekOf(localTime(MONDAY, 'UTC').day) - 1);
	});
});

describe('achievements', () => {
	it('unlocks the first workout badge with the workout that earned it', () => {
		const first = session(MONDAY);
		const result = run([first]);
		expect(badge(result, 'workouts-1')).toMatchObject({
			unlockedAt: first.endedAt,
			sessionId: first.id
		});
		expect(badge(result, 'workouts-10')).toMatchObject({
			unlockedAt: null,
			progressLabel: '1 of 10 workouts'
		});
		expect(result.sessions[first.id].badgeIds).toContain('workouts-1');
	});

	it('gives XP for sets, the workout, records and badges', () => {
		const first = session(MONDAY, [
			exercise('Leg Press', [set(10_000, 10, 'warmup'), set(100_000, 10)])
		]);
		const second = session(MONDAY + DAY, [exercise('Leg Press', [set(110_000, 10)])]);
		const result = run([first, second]);
		// One working set, the workout, and the first-workout and first-tonne badges.
		expect(result.sessions[first.id]).toMatchObject({
			xp: XP.set + XP.workout + 2 * XP.badge,
			records: 0
		});
		// A heavier set is a record, and the first record is a badge.
		expect(result.sessions[second.id]).toMatchObject({
			xp: XP.set + XP.workout + XP.record + XP.badge,
			records: 1,
			badgeIds: ['records-1']
		});
		expect(result.level.xp).toBe(result.sessions[first.id].xp + result.sessions[second.id].xp);
		expect(result.sessions[first.id].levelUp).toBe(2);
	});

	it('keeps a weekly streak while the target is hit each week', () => {
		const weeks = [0, 1, 2, 3].flatMap((week) =>
			[0, 2, 4].map((day) => session(MONDAY + (week * 7 + day) * DAY))
		);
		const result = run(weeks);
		expect(badge(result, 'streak-4').sessionId).toBe(weeks.at(-1)!.id);
		expect(result.streak).toMatchObject({ current: 4, longest: 4, weeklyTarget: 3 });
	});

	it('keeps last week alive until this week ends, then drops it', () => {
		const weeks = [0, 2, 4].map((day) => session(MONDAY + day * DAY));
		const nextWeek = MONDAY + 8 * DAY;
		expect(run(weeks, { now: nextWeek }).streak).toMatchObject({ current: 1, thisWeek: 0 });
		expect(run(weeks, { now: nextWeek + 7 * DAY }).streak.current).toBe(0);
	});

	it('breaks the streak when a week misses the target', () => {
		const sessions = [
			...[0, 2, 4].map((day) => session(MONDAY + day * DAY)),
			session(MONDAY + 7 * DAY),
			...[14, 16, 18].map((day) => session(MONDAY + day * DAY))
		];
		expect(run(sessions).streak).toMatchObject({ current: 1, longest: 1 });
	});

	it('counts assisted sets for nothing but unassisted badges, and both sides for volume', () => {
		const result = run([
			session(MONDAY, [
				exercise('Assisted Pull-up', [set(20_000, 8), set(0, 5)], {
					loadType: 'bodyweight_assisted'
				}),
				exercise('Concentration Curl', [
					{
						...set(10_000, 10),
						sides: {
							left: { weightG: 10_000, reps: 10, durationSeconds: null },
							right: { weightG: 10_000, reps: 10, durationSeconds: null }
						}
					}
				])
			])
		]);
		expect(badge(result, 'unassisted').unlockedAt).not.toBeNull();
		expect(badge(result, 'volume-1t').value).toBe(200_000);
	});

	it('measures lifts against body weight, from the workout or the last weigh-in', () => {
		const bench = [exercise('Barbell Bench Press - Medium Grip', [set(80_000, 1)])];
		const withWeight = run([session(MONDAY, bench, { bodyWeightG: 80_000 })]);
		expect(badge(withWeight, 'bench-1x').unlockedAt).not.toBeNull();
		expect(badge(withWeight, 'bench-1.5x').progressLabel).toBe('Best 1× of 1.5× body weight');

		const fromWeighIn = run([session(MONDAY, bench)], {
			weighIns: [{ measuredAt: MONDAY - DAY, weightG: 100_000 }]
		});
		expect(badge(fromWeighIn, 'bench-1x')).toMatchObject({
			unlockedAt: null,
			progressLabel: 'Best 0.8× of 1× body weight'
		});
		expect(badge(run([session(MONDAY, bench)]), 'bench-1x').progressLabel).toBe('Not lifted yet');
	});

	it('rewards following a plan day, warm-ups and early starts', () => {
		const planned = session(Date.UTC(2025, 0, 6, 6), undefined, {
			planDayId: 'day',
			warmedUp: true
		});
		const skipped = session(MONDAY + DAY, [exercise('Leg Press', [], { isSkipped: true })], {
			planDayId: 'day'
		});
		const result = run([planned, skipped]);
		expect(badge(result, 'full-days-1').sessionId).toBe(planned.id);
		expect(badge(result, 'full-days-10').value).toBe(1);
		expect(badge(result, 'warmups-10').value).toBe(1);
		expect(badge(result, 'early-bird-5').value).toBe(1);
	});

	it('unlocks weigh-in streaks from consecutive days', () => {
		const weighIns = [0, 1, 2, 3, 4, 5, 7, 8].map((day) => ({
			measuredAt: MONDAY + day * DAY,
			weightG: 80_000
		}));
		const result = run([], { weighIns, now: MONDAY + 9 * DAY });
		expect(badge(result, 'weigh-in-7')).toMatchObject({ value: 6, unlockedAt: null });
		const full = run([], {
			weighIns: [...weighIns, { measuredAt: MONDAY + 6 * DAY, weightG: 80_000 }],
			now: MONDAY + 9 * DAY
		});
		expect(badge(full, 'weigh-in-7')).toMatchObject({ value: 9, sessionId: null });
		expect(full.level.xp).toBe(XP.badge);
	});
});
