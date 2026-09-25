// What a workout is called in lists and headings.

export const HOME_WORKOUT_NAME = 'Home workout';

/** A gym workout is named after its plan day; a home workout has no plan day. */
export function sessionName(session: {
	kind: string;
	dayTitle: string | null;
	dayName: string | null;
}): string {
	if (session.kind === 'home') return HOME_WORKOUT_NAME;
	return session.dayTitle ?? session.dayName ?? 'Workout';
}

/** `today`, `yesterday` or `3 days ago`, counting calendar days rather than 24-hour periods. */
export function daysAgoLabel(timestamp: number, now: number): string {
	const day = (value: number) => new Date(value).setHours(0, 0, 0, 0);
	// Rounding absorbs the hour a daylight-saving change adds to or removes from a day.
	const days = Math.max(0, Math.round((day(now) - day(timestamp)) / 86_400_000));
	if (days === 0) return 'today';
	if (days === 1) return 'yesterday';
	return `${days} days ago`;
}
