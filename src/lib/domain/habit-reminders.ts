import type { HabitAlerts } from '$lib/schemas/habits';
import type { HabitStats } from './habits';
import { simple } from './habit-templates';

export type Reminder = {
	day: string;
	time: string;
	title: string;
	body: string;
	id?: string;
	canCheck?: boolean;
	group?: string;
};
export function reminders(
	habits: HabitStats[],
	prefs: HabitAlerts,
	day: string,
	future = false
): Reminder[] {
	if (!prefs.enabled) return [];
	const due = habits.filter((h) =>
		future ? h.status(day) === 'upcoming' : h.due && !h.done && h.status(day) !== 'slip'
	);
	const alerts: Reminder[] = [];
	for (const h of due) {
		if (h.config.remindAt && !(h.config.kind === 'auto' && h.config.source === 'calories')) {
			alerts.push({
				day,
				time: h.config.remindAt,
				id: h.id,
				canCheck: simple(h.config.kind),
				title: h.name,
				body: 'Time for your habit check-in.'
			});
		}
	}
	for (const group of ['Morning', 'Evening', 'Streaks']) {
		const risk = group === 'Streaks';
		const time = risk ? prefs.risk : group === 'Morning' ? prefs.morning : prefs.evening;
		const count = due.filter(
			(h) =>
				(risk ? h.current > 0 : h.config.routine === group) &&
				!(h.config.kind === 'auto' && h.config.source === 'calories')
		).length;
		if (time && count)
			alerts.push({
				day,
				time,
				group,
				title: risk ? 'Keep your streak going' : group + ' routine',
				body: count + ' habit' + (count === 1 ? '' : 's') + ' left to check in.'
			});
	}
	return alerts;
}
