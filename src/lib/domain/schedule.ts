// Training-day resolution: weekly vs sequential.

export interface PlanDayRef {
	id: string;
	position: number;
}

export interface ScheduleSlot {
	planDayId: string;
	weekday: number; // 0=Sunday .. 6=Saturday
}

export function resolveWeeklyDay(slots: ScheduleSlot[], weekday: number): string | null {
	const match = slots.find((s) => s.weekday === weekday);
	return match ? match.planDayId : null;
}

export function resolveSequentialDay(
	orderedDayIds: string[],
	lastCompletedDayId: string | null
): string | null {
	if (orderedDayIds.length === 0) return null;
	if (!lastCompletedDayId) return orderedDayIds[0];
	const idx = orderedDayIds.indexOf(lastCompletedDayId);
	if (idx === -1) return orderedDayIds[0];
	return orderedDayIds[(idx + 1) % orderedDayIds.length];
}

export function orderDaysByPosition(days: PlanDayRef[]): string[] {
	return [...days].sort((a, b) => a.position - b.position).map((d) => d.id);
}

/** The first scheduled training day after `weekday`, looking up to a week ahead. */
export function nextScheduledDay(
	slots: ScheduleSlot[],
	weekday: number
): (ScheduleSlot & { daysAway: number }) | null {
	for (let daysAway = 1; daysAway <= 7; daysAway++) {
		const next = (weekday + daysAway) % 7;
		const slot = slots.find((item) => item.weekday === next);
		if (slot) return { planDayId: slot.planDayId, weekday: slot.weekday, daysAway };
	}
	return null;
}

export const WEEKDAY_NAMES = [
	'Sunday',
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday'
] as const;

/** `today`, `tomorrow` or `on Tuesday` for a scheduled day `daysAway` from today. */
export function whenLabel(weekday: number, daysAway: number): string {
	if (daysAway === 0) return 'today';
	if (daysAway === 1) return 'tomorrow';
	return `on ${WEEKDAY_NAMES[weekday]}`;
}
