import { formatDuration } from './duration';

type SetAmount = {
	reps: number | null;
	durationSeconds: number | null;
	displayWeightG: number | null;
};
type TargetAmount = {
	setCount: number;
	minReps: number | null;
	maxReps: number | null;
	durationSeconds: number | null;
};

const kg = (grams: number | null) => `${((grams ?? 0) / 1000).toFixed(1)} kg`;

/** `80.0 kg × 10` for counted sets; `45 s` or `10.0 kg · 1:30` for timed ones. */
export function setLabel(set: SetAmount): string {
	if (set.durationSeconds !== null) {
		const time = formatDuration(set.durationSeconds);
		return set.displayWeightG ? `${kg(set.displayWeightG)} · ${time}` : time;
	}
	return `${kg(set.displayWeightG)} × ${set.reps ?? '—'}`;
}

/** `4 × 8–10`, `3 × 5` or `3 × 45 s`. */
export function targetLabel(target: TargetAmount): string {
	return `${target.setCount} × ${targetAmount(target)}`;
}

/** The per-set part of a target: `8–10`, `5`, `45 s`. */
export function targetAmount(target: Omit<TargetAmount, 'setCount'>): string {
	if (target.durationSeconds !== null) return formatDuration(target.durationSeconds);
	if (target.minReps === null) return '—';
	return target.maxReps !== null && target.maxReps !== target.minReps
		? `${target.minReps}–${target.maxReps}`
		: String(target.minReps);
}
