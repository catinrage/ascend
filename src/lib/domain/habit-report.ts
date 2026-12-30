import { XP, type Badge } from './achievements';
import { milestones, shiftDay, type HabitStats, type ActivityLog } from './habits';
import { WEEKDAY_NAMES } from './schedule';

type Count = { done: number; due: number };
function empty(): Count {
	return { done: 0, due: 0 };
}
function add(sum: Count, c: Count) {
	sum.due += c.due;
	sum.done += c.done;
}
export function percent(c: Count) {
	return c.due ? Math.round((c.done * 100) / c.due) : 0;
}
export function habitReport(habits: HabitStats[], today: string, activity: ActivityLog = {}) {
	const days: Record<string, Count> = {},
		months: Record<string, Count> = {};
	const dailyXp: Record<string, number> = {};
	const weekdays = Array.from({ length: 7 }, empty);
	const training = empty(),
		rest = empty(),
		week = empty(),
		previous = empty();
	const start = shiftDay(today, -6),
		prior = shiftDay(today, -13),
		recent = shiftDay(today, -29);
	const reasons: Record<string, number> = {};
	let best = 0;
	for (const h of habits) {
		best = Math.max(h.best, best);
		for (const [day, state] of Object.entries(h.states)) {
			if (!['done', 'missed', 'partial', 'due', 'slip', 'unlogged'].includes(state)) continue;
			const count = (days[day] ??= empty());
			count.due++;
			if (state === 'done') count.done++;
			const reason = h.entries[day]?.reason;
			if (reason && state !== 'done' && day >= recent) reasons[reason] = (reasons[reason] ?? 0) + 1;
		}
	}
	let perfect = 0,
		weeks = 0,
		run = 0,
		longest = 0,
		total = 0;
	let firstPerfect = '',
		firstWeek = '',
		last = '';
	for (const day of Object.keys(days).sort()) {
		const count = days[day];
		dailyXp[day] = count.done * 10;
		total += count.done;
		add((months[day.slice(0, 7)] ??= empty()), count);
		if (day >= start) add(week, count);
		else if (day >= prior) add(previous, count);
		if (day >= recent && day < today) {
			add(weekdays[new Date(day).getUTCDay()], count);
			add(activity[day]?.workout ? training : rest, count);
		}
		if (count.done === count.due) {
			perfect++;
			dailyXp[day] += 15;
			firstPerfect ||= day;
			run = last && shiftDay(last, 1) === day ? run + 1 : 1;
			last = day;
			longest = Math.max(longest, run);
			if (run % 7 === 0) {
				weeks++;
				dailyXp[day] += 50;
				firstWeek ||= day;
			}
		}
	}
	const bestMonth = Object.entries(months).sort(
		(a, b) => percent(b[1]) - percent(a[1]) || b[1].done - a[1].done
	)[0];
	const insights: string[] = [];
	if (training.due && rest.due)
		insights.push(
			'Last 30 days · ' +
				percent(training) +
				'% on workout days and ' +
				percent(rest) +
				'% on rest days, excluding today.'
		);
	const hardest = weekdays
		.map((c, i) => ({ ...c, i }))
		.filter((c) => c.due >= 2 && c.done < c.due)
		.sort((a, b) => percent(a) - percent(b))[0];
	if (hardest)
		insights.push(
			'You completed ' +
				hardest.done +
				' of ' +
				hardest.due +
				' on ' +
				WEEKDAY_NAMES[hardest.i] +
				's in the last 30 days. Try a smaller target or an earlier reminder.'
		);
	const reason = Object.entries(reasons).sort((a, b) => b[1] - a[1])[0];
	if (reason)
		insights.push(
			'Most common reason for missing a habit in the last 30 days · ' +
				reason[0] +
				' (' +
				reason[1] +
				').'
		);
	const badges: Badge[] = [];
	function badge(
		id: string,
		title: string,
		description: string,
		goal: number,
		value: number,
		date: string,
		icon: Badge['icon']
	) {
		if (date) dailyXp[date] = (dailyXp[date] ?? 0) + XP.badge;
		badges.push({
			id: 'routine-' + id,
			group: 'habits',
			title,
			description,
			goal,
			value,
			progressLabel: Math.min(goal, value) + ' of ' + goal,
			icon,
			unlockedAt: date ? Date.parse(date + 'T12:00Z') : null,
			sessionId: null
		});
	}
	for (const n of milestones) {
		const day = habits
			.map((h) => h.earned[n])
			.filter(Boolean)
			.sort()[0];
		badge(
			String(n),
			n + ' in a row',
			'Reach a ' + n + ' check-in streak on one habit.',
			n,
			best,
			day,
			'flame'
		);
	}
	badge(
		'perfect',
		'Perfect day',
		'Complete every habit due in a day.',
		1,
		perfect,
		firstPerfect,
		'sun'
	);
	badge(
		'week',
		'Perfect week',
		'Complete seven perfect days in a row.',
		7,
		longest,
		firstWeek,
		'trophy'
	);
	const challenge = habits
		.map((h) => h.firstChallengeDay)
		.filter(Boolean)
		.sort()[0];
	badge(
		'challenge',
		'Challenge champion',
		'Finish a habit challenge.',
		1,
		challenge ? 1 : 0,
		challenge,
		'flag'
	);
	const xp = Object.values(dailyXp).reduce((sum, value) => sum + value, 0);
	return {
		dailyXp,
		days,
		week,
		previous,
		training,
		rest,
		bestMonth,
		perfect,
		weeks,
		longest,
		total,
		xp,
		badges,
		insights
	};
}
