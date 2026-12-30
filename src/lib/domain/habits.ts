import { defaults, type HabitConfig, type HabitEntry } from '$lib/schemas/habits';
export type HabitSchedule = {
	startsOn: string;
	weekdays: string;
	archived: number;
	config?: HabitConfig;
};
export type HabitHistory = {
	id: string;
	name: string;
	schedules: HabitSchedule[];
	checkins: string[];
	entries?: Record<string, HabitEntry>;
};
export type Activity = {
	workout?: number;
	warmup?: number;
	weight?: number;
	photo?: number;
	protein?: number;
	calories?: number;
	proteinTarget?: number;
	calorieTarget?: number;
};
export type ActivityLog = Record<string, Activity>;
export function dayFormatter(timeZone: string) {
	return new Intl.DateTimeFormat('sv-SE', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	});
}
export function localDay(timeZone: string, now = Date.now()) {
	return dayFormatter(timeZone).format(now);
}
export function shiftDay(day: string, offset: number) {
	const date = new Date(day);
	date.setUTCDate(date.getUTCDate() + offset);
	return date.toISOString().slice(0, 10);
}
export function isScheduled(schedule: HabitSchedule | undefined, day: string) {
	return (
		!!schedule &&
		!schedule.archived &&
		schedule.startsOn <= day &&
		(!schedule.config?.vacationUntil || schedule.config.vacationUntil < day) &&
		schedule.weekdays.includes(String(new Date(day).getUTCDay()))
	);
}
export function autoProgress(c: HabitConfig, a: Activity, today: boolean) {
	const value = a[c.source] ?? 0;
	switch (c.source) {
		case 'calories':
			return {
				done: !today && value > 0 && !!a.calorieTarget && value <= a.calorieTarget,
				label: !a.calorieTarget
					? 'Set a calorie target'
					: value + ' / ' + a.calorieTarget + ' kcal · checked at midnight'
			};
		case 'protein':
			return {
				done: !!a.proteinTarget && value >= a.proteinTarget,
				label: a.proteinTarget
					? Math.round(value) + ' / ' + a.proteinTarget + ' g'
					: 'Set a protein target'
			};
		default:
			return { done: value > 0, label: value ? 'Logged automatically' : 'Waiting for a log' };
	}
}
export const milestones = [7, 14, 30, 60, 100, 365];
export function entryProgress(c: HabitConfig, entry: HabitEntry) {
	if (c.kind === 'checklist') return c.items.every((_, i) => entry.items?.includes(i));
	if (!['range', 'duration', 'counter', 'quantity'].includes(c.kind)) return false;
	if (entry.value === undefined) return false;
	return entry.value >= c.target && (c.kind !== 'range' || entry.value <= c.max);
}
export type DayState =
	| 'off'
	| 'done'
	| 'missed'
	| 'due'
	| 'upcoming'
	| 'partial'
	| 'recovery'
	| 'frozen'
	| 'flexible'
	| 'slip'
	| 'unlogged';
export function habitStats(habit: HabitHistory, today: string, activity: ActivityLog = {}) {
	const { schedules } = habit;
	const completed = new Set(habit.checkins);
	const firstDay = schedules[0].startsOn;
	const recentStart = shiftDay(today, -29);
	const states: Record<string, DayState> = {};
	const streaks: Record<string, number> = {};
	const earned: Record<number, string> = {};
	const history = habit.entries ?? {};
	const slipDays: string[] = [];
	let recentSlips = 0,
		cleanDays = 0,
		unlogged = 0;
	let index = 0,
		current = 0,
		best = 0,
		total = 0,
		recentDone = 0,
		recentDue = 0,
		freezes = 0,
		weekCount = 0,
		challengeCount = 0;
	let lastMiss = '',
		lastDone = '',
		challengeDay = '';
	const schedule = schedules.findLast((s) => s.startsOn <= today) ?? schedules[0];
	const config = schedule.config ?? defaults;
	const start = config.challengeStart ?? firstDay;
	let pending: string[] = [];
	let weeklyGoal = 0;
	let protectedDays = 0;
	let firstChallengeDay = '';
	let seriesStart = '',
		seriesCount = 0;
	for (let day = firstDay; day <= today; day = shiftDay(day, 1)) {
		while (schedules[index + 1]?.startsOn <= day) index++;
		const rule = schedules[index],
			c = rule.config ?? defaults,
			entry = history[day];
		const weekday = new Date(day).getUTCDay();
		// Settle a weekly quota only after Sunday, even if Sunday itself was logged.
		if (weekday === 1) {
			const missing = Math.min(pending.length, weeklyGoal - weekCount - protectedDays);
			if (missing > 0) {
				current = 0;
				for (const missed of pending.slice(-missing)) {
					states[missed] = 'missed';
					lastMiss = missed;
					if (missed >= recentStart) recentDue++;
				}
			}
			pending = [];
			weekCount = weeklyGoal = protectedDays = 0;
		}
		const logged = completed.has(day);
		if (!logged && !isScheduled(rule, day) && !entry) continue;
		const automatic = c.kind === 'auto' && autoProgress(c, activity[day] ?? {}, day === today).done;
		const done = logged || automatic || !!(entry && !entry.reason && entryProgress(c, entry));
		const weekly = c.kind === 'frequency';
		if (c.kind === 'avoid' && entry?.slips) {
			states[day] = 'slip';
			slipDays.push(day);
			current = 0;
			lastMiss = day;
			if (day >= recentStart) {
				recentSlips += entry.slips;
				recentDue++;
			}
			continue;
		}
		if (weekly) weeklyGoal = c.target;
		if (!done && entry?.reason === 'Recovery') {
			states[day] = 'recovery';
			if (weekly) protectedDays++;
			continue;
		}
		if (!done && entry?.reason === 'Freeze' && freezes > 0) {
			freezes--;
			if (weekly) protectedDays++;
			states[day] = 'frozen';
			continue;
		}
		if (weekly && !done) {
			if (weekCount + protectedDays >= c.target) continue;
			// A frequency target can still be met on any remaining day of the week.
			if (day !== today) {
				pending.push(day);
				states[day] = 'flexible';
				continue;
			}
		}
		if (done) {
			states[day] = 'done';
			if (c.kind === 'avoid') cleanDays++;
			total++;
			current++;
			if (weekly) weekCount++;
			lastDone = day;
			if (c.challenge) {
				const since = c.challengeStart ?? firstDay;
				if (seriesStart !== since) {
					seriesCount = 0;
					seriesStart = since;
				}
				if (++seriesCount === c.challenge) firstChallengeDay ||= day;
			}
			if (day >= start) {
				challengeCount++;
				if (challengeCount === config.challenge) challengeDay = day;
			}
			if (total % 7 === 0) freezes = Math.min(2, freezes + 1);
			if (milestones.includes(current)) earned[current] ??= day;
			best = Math.max(best, current);
			streaks[day] = current;
		} else {
			states[day] =
				entry && !entry.reason && ((entry.value ?? 0) > 0 || (entry.items?.length ?? 0) > 0)
					? 'partial'
					: day === today
						? 'due'
						: 'missed';
			if (day < today) {
				if (c.kind === 'avoid') {
					states[day] = 'unlogged';
					if (day >= recentStart) unlogged++;
				}
				current = 0;
				lastMiss = day;
			}
		}
		if (day >= recentStart) {
			recentDue++;
			if (done) recentDone++;
		}
	}
	function status(day: string): DayState {
		if (day <= today) return states[day] ?? 'off';
		if (config.kind === 'frequency' && weekCount + protectedDays >= config.target) {
			const daysUntilMonday = 7 - ((new Date(today).getUTCDay() + 6) % 7);
			if (day < shiftDay(today, daysUntilMonday)) return 'off';
		}
		return isScheduled(
			schedules.findLast((s) => s.startsOn <= day),
			day
		)
			? 'upcoming'
			: 'off';
	}
	const state = status(today);
	return {
		id: habit.id,
		name: habit.name,
		firstDay,
		schedule,
		config,
		current,
		best,
		total,
		recentDone,
		recentDue,
		done: state === 'done',
		due:
			!schedule.archived &&
			config.vacationUntil < today &&
			['done', 'due', 'partial', 'slip'].includes(state),
		status,
		states,
		streaks,
		earned,
		freezes,
		weekCount,
		challengeCount,
		challengeDay,
		firstChallengeDay,
		lastMiss,
		lastDone,
		entries: history,
		slipDays,
		recentSlips,
		cleanDays,
		unlogged,
		schedules,
		auto: config.kind === 'auto' ? autoProgress(config, activity[today] ?? {}, true) : undefined
	};
}
export type HabitStats = ReturnType<typeof habitStats>;
