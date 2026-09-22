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
