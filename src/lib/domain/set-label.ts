import { formatDuration } from './duration';

type SetAmount = {
	reps: number | null;
	durationSeconds: number | null;
	displayWeightG: number | null;
	/** Set broken into bouts, e.g. [10, 10, 10] seconds or [5, 3, 2] reps. */
	bouts?: number[] | null;
	/** The weight is assistance (an assisted dip machine): shown as `−20.0 kg`. */
	assisted?: boolean;
};
type TargetAmount = {
	setCount: number;
	minReps: number | null;
	maxReps: number | null;
	durationSeconds: number | null;
};

const kg = (grams: number | null) => `${((grams ?? 0) / 1000).toFixed(1)} kg`;
const ASSIST_SIGN = '−';

/**
 * `80.0 kg × 10` for counted sets and `12 reps` for unloaded ones; `45 s` or `10.0 kg · 1:30`
 * for timed ones. Broken sets show their bouts: `80.0 kg × 5+3+2`, `10+10+10 s`. Assisted
 * sets show the assistance as taken off: `−20.0 kg × 10`.
 */
export function setLabel(set: SetAmount): string {
	const bouts = set.bouts && set.bouts.length > 1 ? set.bouts : null;
	const load = set.displayWeightG
		? `${set.assisted ? ASSIST_SIGN : ''}${kg(set.displayWeightG)}`
		: null;
	if (set.durationSeconds !== null) {
		const time = bouts ? boutTimes(bouts) : formatDuration(set.durationSeconds);
		return load ? `${load} · ${time}` : time;
	}
	const reps = bouts ? bouts.join('+') : (set.reps ?? '—');
	return load ? `${load} × ${reps}` : `${reps} reps`;
}

function boutTimes(bouts: number[]) {
	return bouts.every((bout) => bout < 60)
		? `${bouts.join('+')} s`
		: bouts.map(formatDuration).join(' + ');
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

/**
 * A set split in two for tight spaces: `{ load: '12.5 kg', amount: '× 10' }`. The load is null
 * for unloaded sets, whose amount then says what it counts: `12 reps`, `45 s`.
 */
export function setParts(set: SetAmount): { load: string | null; amount: string } {
	const load = set.displayWeightG
		? `${set.assisted ? ASSIST_SIGN : ''}${Math.round(set.displayWeightG / 10) / 100} kg`
		: null;
	const bouts = set.bouts && set.bouts.length > 1 ? set.bouts : null;
	if (set.durationSeconds !== null) {
		return { load, amount: bouts ? boutTimes(bouts) : formatDuration(set.durationSeconds) };
	}
	const reps = bouts ? bouts.join('+') : String(set.reps ?? '—');
	return { load, amount: load ? `× ${reps}` : `${reps} reps` };
}
