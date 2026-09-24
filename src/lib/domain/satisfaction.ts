// How the owner rated a finished workout.
export const SATISFACTION_OPTIONS = [
	{ value: 1, label: 'Rough' },
	{ value: 2, label: 'Meh' },
	{ value: 3, label: 'Okay' },
	{ value: 4, label: 'Good' },
	{ value: 5, label: 'Great' }
] as const;

/** `Good (4/5)`, or null when the workout was not rated. */
export function satisfactionLabel(value: number | null): string | null {
	const option = SATISFACTION_OPTIONS.find((item) => item.value === value);
	return option ? `${option.label} (${option.value}/5)` : null;
}
