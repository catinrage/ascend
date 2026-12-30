import type { habitSchedules } from '$lib/core/db/schema';

export type HabitSchedule = Omit<typeof habitSchedules.$inferSelect, 'habitId'>;
export type HabitHistory = {
	id: string;
	name: string;
	schedules: HabitSchedule[];
	checkins: string[];
};

export function localDay(timeZone: string, now = Date.now()) {
	return new Intl.DateTimeFormat('sv-SE', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(now);
}

// ISO date keys represent calendar days. Walk them in UTC so DST can't skip or repeat a day.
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
		schedule.weekdays.includes(String(new Date(day).getUTCDay()))
	);
}

/** Schedules arrive in ascending order. A check-in survives a schedule edit later that day. */
export function habitStats(habit: HabitHistory, today: string) {
	const { schedules } = habit;
	const completed = new Set(habit.checkins);
	const firstDay = schedules[0].startsOn;
	const recentStart = shiftDay(today, -29);
	let index = 0;
	let current = 0;
	let best = 0;
	let total = 0;
	let recentDone = 0;
	let recentDue = 0;

	for (let day = firstDay; day <= today; day = shiftDay(day, 1)) {
		while (schedules[index + 1]?.startsOn <= day) index++;
		const done = completed.has(day);
		if (!done && !isScheduled(schedules[index], day)) continue;
		if (done) {
			total++;
			current++;
			best = Math.max(best, current);
		} else if (day < today) {
			current = 0;
		}
		if (day >= recentStart) {
			recentDue++;
			if (done) recentDone++;
		}
	}

	const schedule = schedules[index];
	return {
		id: habit.id,
		name: habit.name,
		firstDay,
		schedule,
		current,
		best,
		total,
		recentDone,
		recentDue,
		done: completed.has(today),
		due: !schedule.archived && (completed.has(today) || isScheduled(schedule, today)),
		status(day: string) {
			if (completed.has(day)) return 'done';
			if (
				!isScheduled(
					schedules.findLast((s) => s.startsOn <= day),
					day
				)
			)
				return 'off';
			return day > today ? 'upcoming' : day === today ? 'due' : 'missed';
		}
	};
}

export type HabitStats = ReturnType<typeof habitStats>;
