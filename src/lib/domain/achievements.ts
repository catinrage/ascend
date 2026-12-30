// Badges, weekly streaks and levels, all worked out from what is already logged. History is
// replayed in order, so each badge knows the workout (or weigh-in) that unlocked it and old
// workouts show what they earned. Assisted sets add no volume and one-sided sets count both
// sides, as everywhere else.

import { isAssisted } from './assisted';
import { addToBests, emptyBests, newRecords, type Bests, type RecordSet } from './records';
import { setVolumeG } from './sides';

export type AchievementSet = RecordSet & { bodyWeightGSnapshot?: number | null };

export type AchievementExercise = {
	exerciseId: string;
	name: string;
	loadType: string;
	isSkipped: boolean;
	/** In the order they were done. */
	sets: AchievementSet[];
};

export type AchievementSession = {
	id: string;
	kind: string;
	startedAt: number;
	endedAt: number | null;
	planDayId: string | null;
	/** The warm-up was started and finished, not skipped. */
	warmedUp: boolean;
	bodyWeightG: number | null;
	exercises: AchievementExercise[];
};

export type WeighIn = { measuredAt: number; weightG: number };

export type AchievementGroup = 'consistency' | 'strength' | 'volume' | 'habits';

export const ACHIEVEMENT_GROUPS: { id: AchievementGroup; title: string }[] = [
	{ id: 'consistency', title: 'Consistency' },
	{ id: 'strength', title: 'Strength' },
	{ id: 'volume', title: 'Volume' },
	{ id: 'habits', title: 'Habits' }
];

export type BadgeIcon =
	| 'flag'
	| 'calendar'
	| 'flame'
	| 'activity'
	| 'trophy'
	| 'dumbbell'
	| 'unlock'
	| 'weight'
	| 'sun'
	| 'list'
	| 'home'
	| 'scale';

export type Badge = {
	id: string;
	group: AchievementGroup;
	title: string;
	description: string;
	icon: BadgeIcon;
	goal: number;
	/** How far along it is now; at least `goal` once unlocked. */
	value: number;
	/** `38 of 50 workouts`. */
	progressLabel: string;
	unlockedAt: number | null;
	/** The workout that unlocked it; null for a weigh-in or when still locked. */
	sessionId: string | null;
};

export type Level = {
	level: number;
	title: string;
	xp: number;
	/** XP earned since reaching this level, and needed to reach the next. */
	xpIntoLevel: number;
	xpForNext: number;
};

export type SessionRewards = {
	xp: number;
	records: number;
	badgeIds: string[];
	/** The level reached when this workout moved up one or more levels. */
	levelUp: number | null;
};

export type Achievements = {
	badges: Badge[];
	level: Level;
	streak: {
		/** Weeks in a row the weekly target was hit; this week counts once it is hit. */
		current: number;
		longest: number;
		weeklyTarget: number;
		thisWeek: number;
	};
	sessions: Record<string, SessionRewards>;
};

export const XP = { set: 10, workout: 50, record: 25, badge: 100 } as const;

const LEVEL_TITLES: [number, string][] = [
	[40, 'Legend'],
	[30, 'Titan'],
	[20, 'Steel'],
	[15, 'Iron'],
	[10, 'Committed'],
	[5, 'Regular'],
	[1, 'Rookie']
];

/** Total XP needed to reach a level: 100, 300, 600, … more each level. */
export function xpForLevel(level: number) {
	return 50 * level * (level - 1);
}

export function levelFor(xp: number): Level {
	let level = 1;
	while (xpForLevel(level + 1) <= xp) level += 1;
	const start = xpForLevel(level);
	return {
		level,
		title: LEVEL_TITLES.find(([from]) => level >= from)![1],
		xp,
		xpIntoLevel: xp - start,
		xpForNext: xpForLevel(level + 1) - start
	};
}

type Lift = 'bench' | 'squat' | 'deadlift';

/** The barbell lifts with body-weight milestones; variations that move less are left out. */
const LIFTS: { lift: Lift; name: RegExp; not: RegExp }[] = [
	{ lift: 'bench', name: /bench press/i, not: /incline|decline|close|guillotine|floor|board/i },
	{ lift: 'squat', name: /squat/i, not: /hack|split|jump|bench|overhead|zercher|pistol|sissy/i },
	{ lift: 'deadlift', name: /deadlift/i, not: /romanian|stiff|single|rack|deficit|clean|snatch/i }
];

export function liftOf(name: string, loadType: string): Lift | null {
	if (loadType !== 'barbell') return null;
	return LIFTS.find((item) => item.name.test(name) && !item.not.test(name))?.lift ?? null;
}

type Stats = {
	workouts: number;
	homeWorkouts: number;
	warmups: number;
	fullDays: number;
	earlyBirds: number;
	records: number;
	volumeG: number;
	unassistedSets: number;
	longestWeekStreak: number;
	longestWeighInStreak: number;
	/** The heaviest set of each lift as a multiple of body weight. */
	ratio: Record<Lift, number>;
};

type Unit = 'count' | 'tonnes' | 'ratio';

type Definition = {
	id: string;
	group: AchievementGroup;
	title: string;
	description: string;
	icon: BadgeIcon;
	goal: number;
	unit: Unit;
	/** What is counted, for the progress label: `workouts`. */
	noun?: string;
	value: (stats: Stats) => number;
};

function counted(
	base: Omit<Definition, 'id' | 'title' | 'description' | 'goal' | 'unit'> & { id: string },
	tiers: [number, string, string][]
): Definition[] {
	return tiers.map(([goal, title, description]) => ({
		...base,
		id: `${base.id}-${goal}`,
		title,
		description,
		goal,
		unit: 'count'
	}));
}

function liftBadges(lift: Lift, liftName: string, tiers: [number, string][]): Definition[] {
	return tiers.map(([goal, title]) => ({
		id: `${lift}-${goal}x`,
		group: 'strength',
		title,
		description: `${liftName} ${goal}× your body weight for a rep`,
		icon: 'dumbbell',
		goal,
		unit: 'ratio',
		value: (stats) => stats.ratio[lift]
	}));
}

const TONNE_G = 1_000_000;

export const DEFINITIONS: Definition[] = [
	...counted(
		{
			id: 'workouts',
			group: 'consistency',
			icon: 'flag',
			noun: 'workouts',
			value: (s) => s.workouts
		},
		[
			[1, 'First rep', 'Finish your first workout'],
			[10, 'Getting started', 'Finish 10 workouts'],
			[25, 'Regular', 'Finish 25 workouts'],
			[50, 'Committed', 'Finish 50 workouts'],
			[100, 'Centurion', 'Finish 100 workouts'],
			[250, 'Iron habit', 'Finish 250 workouts']
		]
	),
	...counted(
		{
			id: 'streak',
			group: 'consistency',
			icon: 'flame',
			noun: 'weeks',
			value: (s) => s.longestWeekStreak
		},
		[
			[4, 'On a roll', 'Hit your weekly target 4 weeks in a row'],
			[12, 'Quarter strong', 'Hit your weekly target 12 weeks in a row'],
			[26, 'Half-year hero', 'Hit your weekly target 26 weeks in a row'],
			[52, 'Year of iron', 'Hit your weekly target 52 weeks in a row']
		]
	),
	...counted(
		{ id: 'records', group: 'strength', icon: 'trophy', noun: 'records', value: (s) => s.records },
		[
			[1, 'New best', 'Set your first personal record'],
			[10, 'Record breaker', 'Set 10 personal records'],
			[50, 'Record machine', 'Set 50 personal records']
		]
	),
	...liftBadges('bench', 'Bench press', [
		[1, 'Body-weight bench'],
		[1.5, 'Big bench']
	]),
	...liftBadges('squat', 'Squat', [
		[1.5, 'Strong legs'],
		[2, 'Double body-weight squat']
	]),
	...liftBadges('deadlift', 'Deadlift', [
		[2, 'Double body-weight deadlift'],
		[2.5, 'Deadlift beast']
	]),
	{
		id: 'unassisted',
		group: 'strength',
		title: 'Unassisted',
		description: 'Do a set of an assisted exercise with no assistance',
		icon: 'unlock',
		goal: 1,
		unit: 'count',
		noun: 'sets',
		value: (s) => s.unassistedSets
	},
	...(
		[
			[1, 'First tonne'],
			[10, 'Ten tonnes'],
			[100, 'Heavy hauler'],
			[1000, 'Thousand-tonne club']
		] as const
	).map(([tonnes, title]): Definition => ({
		id: `volume-${tonnes}t`,
		group: 'volume',
		title,
		description: `Move ${tonnes.toLocaleString('en-US')} t in total`,
		icon: 'weight',
		goal: tonnes * TONNE_G,
		unit: 'tonnes',
		value: (s) => s.volumeG
	})),
	...counted(
		{ id: 'warmups', group: 'habits', icon: 'activity', noun: 'warm-ups', value: (s) => s.warmups },
		[[10, 'Warmed up', 'Do the warm-up before 10 workouts']]
	),
	...counted(
		{ id: 'full-days', group: 'habits', icon: 'list', noun: 'days', value: (s) => s.fullDays },
		[
			[1, 'By the book', 'Finish a plan day with every exercise done'],
			[10, 'Plan follower', 'Finish 10 plan days with every exercise done']
		]
	),
	...counted(
		{
			id: 'early-bird',
			group: 'habits',
			icon: 'sun',
			noun: 'workouts',
			value: (s) => s.earlyBirds
		},
		[[5, 'Early bird', 'Start 5 workouts before 7 am']]
	),
	...counted(
		{ id: 'home', group: 'habits', icon: 'home', noun: 'workouts', value: (s) => s.homeWorkouts },
		[
			[1, 'Home gym', 'Finish a home workout'],
			[10, 'Home regular', 'Finish 10 home workouts']
		]
	),
	...counted(
		{
			id: 'weigh-in',
			group: 'habits',
			icon: 'scale',
			noun: 'days',
			value: (s) => s.longestWeighInStreak
		},
		[
			[7, 'Daily weigh-in', 'Log your body weight 7 days in a row'],
			[30, 'Scale streak', 'Log your body weight 30 days in a row']
		]
	)
];

function trim(value: number, digits: number) {
	return Number(value.toFixed(digits)).toLocaleString('en-US');
}

function progressLabel(definition: Definition, value: number) {
	if (definition.unit === 'tonnes') {
		const tonnes = Math.min(value, definition.goal) / TONNE_G;
		return `${trim(tonnes, tonnes < 10 ? 1 : 0)} of ${trim(definition.goal / TONNE_G, 0)} t`;
	}
	if (definition.unit === 'ratio') {
		return value > 0
			? `Best ${trim(Math.min(value, definition.goal), 2)}× of ${definition.goal}× body weight`
			: 'Not lifted yet';
	}
	if (definition.goal === 1 && value < 1) return 'Not done yet';
	return `${Math.min(value, definition.goal)} of ${definition.goal} ${definition.noun}`;
}

const DAY_MS = 86_400_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

/** A time zone the runtime knows, or UTC. */
export function safeTimeZone(timeZone: string | null | undefined): string {
	if (!timeZone) return 'UTC';
	try {
		new Intl.DateTimeFormat('en-US', { timeZone });
		return timeZone;
	} catch {
		return 'UTC';
	}
}

/** The local calendar day (days since 1970-01-01) and hour of a moment. */
export function localTime(ms: number, timeZone: string) {
	let format = formatters.get(timeZone);
	if (!format) {
		format = new Intl.DateTimeFormat('en-US', {
			timeZone,
			year: 'numeric',
			month: 'numeric',
			day: 'numeric',
			hour: 'numeric',
			hourCycle: 'h23'
		});
		formatters.set(timeZone, format);
	}
	const parts = Object.fromEntries(
		format.formatToParts(new Date(ms)).map((part) => [part.type, Number(part.value)])
	);
	return {
		day: Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS),
		hour: parts.hour
	};
}

/** Weeks start on Monday; day 0 (1 Jan 1970) was a Thursday. */
export function weekOf(day: number) {
	return Math.floor((day + 3) / 7);
}

function emptyStats(): Stats {
	return {
		workouts: 0,
		homeWorkouts: 0,
		warmups: 0,
		fullDays: 0,
		earlyBirds: 0,
		records: 0,
		volumeG: 0,
		unassistedSets: 0,
		longestWeekStreak: 0,
		longestWeighInStreak: 0,
		ratio: { bench: 0, squat: 0, deadlift: 0 }
	};
}

/** Every exercise of a plan day was done: none skipped and each has a set. */
function followedPlan(session: AchievementSession) {
	return (
		session.kind === 'gym' &&
		session.planDayId !== null &&
		session.exercises.length > 0 &&
		session.exercises.every((exercise) => !exercise.isSkipped && exercise.sets.length > 0)
	);
}

type Event =
	| { at: number; session: AchievementSession; weighIn?: undefined }
	| { at: number; weighIn: WeighIn; session?: undefined };

export function achievements(input: {
	habitXp?: Record<string, number>;
	sessions: AchievementSession[];
	weighIns: WeighIn[];
	/** Workouts a week that keep the streak going. */
	weeklyTarget: number;
	timeZone: string;
	now: number;
}): Achievements {
	const timeZone = safeTimeZone(input.timeZone);
	const weeklyTarget = Math.min(7, Math.max(1, Math.round(input.weeklyTarget)));
	const events: Event[] = [
		...input.sessions.map((session) => ({ at: session.endedAt ?? session.startedAt, session })),
		...input.weighIns.map((weighIn) => ({ at: weighIn.measuredAt, weighIn }))
	].sort((a, b) => a.at - b.at);

	const stats = emptyStats();
	const bests = new Map<string, Bests>();
	const weekCounts = new Map<number, number>();
	// Weeks (or days) in a row up to and including each hit week (or weigh-in day).
	const weekRuns = new Map<number, number>();
	const dayRuns = new Map<number, number>();
	const unlocked = new Map<string, { at: number; sessionId: string | null }>();
	const sessions: Record<string, SessionRewards> = {};
	let latestWeightG: number | null = null;
	let xp = 0;

	const unlock = (at: number, sessionId: string | null) => {
		const ids = DEFINITIONS.filter(
			(definition) => !unlocked.has(definition.id) && definition.value(stats) >= definition.goal
		).map((definition) => definition.id);
		for (const id of ids) unlocked.set(id, { at, sessionId });
		xp += ids.length * XP.badge;
		return ids;
	};

	// Habit logs are dated, without times. Apply them at the end of their local day
	// so they affect later levels without becoming part of a workout's reward.
	const bonuses = Object.entries(input.habitXp ?? {})
		.map(([date, value]) => ({ day: Date.parse(date) / 86400000, value }))
		.sort((a, b) => a.day - b.day);
	let nextBonus = 0;
	function applyBonuses(before: number) {
		while (nextBonus < bonuses.length && bonuses[nextBonus].day < before)
			xp += bonuses[nextBonus++].value;
	}
	for (const event of events) {
		if (nextBonus < bonuses.length) applyBonuses(localTime(event.at, timeZone).day);
		if (event.weighIn) {
			latestWeightG = event.weighIn.weightG;
			const { day } = localTime(event.at, timeZone);
			if (!dayRuns.has(day)) {
				dayRuns.set(day, (dayRuns.get(day - 1) ?? 0) + 1);
				stats.longestWeighInStreak = Math.max(stats.longestWeighInStreak, dayRuns.get(day)!);
			}
			unlock(event.at, null);
			continue;
		}
		const session = event.session;
		const levelBefore = levelFor(xp).level;
		const xpBefore = xp;
		let records = 0;

		stats.workouts += 1;
		if (session.kind === 'home') stats.homeWorkouts += 1;
		if (session.warmedUp) stats.warmups += 1;
		if (followedPlan(session)) stats.fullDays += 1;
		const started = localTime(session.startedAt, timeZone);
		if (started.hour < 7) stats.earlyBirds += 1;

		const week = weekOf(localTime(event.at, timeZone).day);
		const inWeek = (weekCounts.get(week) ?? 0) + 1;
		weekCounts.set(week, inWeek);
		if (inWeek === weeklyTarget) {
			weekRuns.set(week, (weekRuns.get(week - 1) ?? 0) + 1);
			stats.longestWeekStreak = Math.max(stats.longestWeekStreak, weekRuns.get(week)!);
		}

		const sessionWeightG = session.bodyWeightG ?? latestWeightG;
		for (const exercise of session.exercises) {
			const assisted = isAssisted(exercise.loadType);
			const lift = liftOf(exercise.name, exercise.loadType);
			let exerciseBests = bests.get(exercise.exerciseId);
			if (!exerciseBests) {
				exerciseBests = emptyBests();
				bests.set(exercise.exerciseId, exerciseBests);
			}
			for (const set of exercise.sets) {
				records += newRecords(exerciseBests, set, { assisted }).length;
				addToBests(exerciseBests, set, { assisted });
				// Assistance is not load moved.
				if (!assisted) stats.volumeG += setVolumeG(set);
				if (set.type === 'warmup') continue;
				xp += XP.set;
				if (assisted && set.displayWeightG === 0 && (set.reps ?? 0) > 0) {
					stats.unassistedSets += 1;
				}
				const bodyWeightG = set.bodyWeightGSnapshot ?? sessionWeightG;
				if (lift && bodyWeightG && (set.reps ?? 0) > 0 && set.displayWeightG) {
					stats.ratio[lift] = Math.max(stats.ratio[lift], set.displayWeightG / bodyWeightG);
				}
			}
		}
		stats.records += records;
		xp += XP.workout + records * XP.record;
		const badgeIds = unlock(event.at, session.id);
		const levelAfter = levelFor(xp).level;
		sessions[session.id] = {
			xp: xp - xpBefore,
			records,
			badgeIds,
			levelUp: levelAfter > levelBefore ? levelAfter : null
		};
	}

	applyBonuses(Infinity);
	const thisWeek = weekOf(localTime(input.now, timeZone).day);
	return {
		badges: DEFINITIONS.map((definition) => {
			const value = definition.value(stats);
			const unlock = unlocked.get(definition.id);
			return {
				id: definition.id,
				group: definition.group,
				title: definition.title,
				description: definition.description,
				icon: definition.icon,
				goal: definition.goal,
				value,
				progressLabel: progressLabel(definition, value),
				unlockedAt: unlock?.at ?? null,
				sessionId: unlock?.sessionId ?? null
			};
		}),
		level: levelFor(xp),
		streak: {
			// Last week's streak is still alive until this week ends.
			current: weekRuns.get(thisWeek) ?? weekRuns.get(thisWeek - 1) ?? 0,
			longest: stats.longestWeekStreak,
			weeklyTarget,
			thisWeek: weekCounts.get(thisWeek) ?? 0
		},
		sessions
	};
}
