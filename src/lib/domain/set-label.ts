import { formatDuration } from './duration';
import { SIDE_LETTER, SIDE_ORDER, type SetSides } from './sides';

type SetAmount = {
	reps: number | null;
	durationSeconds: number | null;
	displayWeightG: number | null;
	/** Set broken into bouts, e.g. [10, 10, 10] seconds or [5, 3, 2] reps. */
	bouts?: number[] | null;
	/** The weight is assistance (an assisted dip machine): shown as `−20.0 kg`. */
	assisted?: boolean;
	/** Each side done on its own: shown as `R 10.0 kg × 10 · L 5.0 kg × 12`. */
	sides?: SetSides | null;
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
	const sides = set.sides;
	if (sides) {
		return SIDE_ORDER.map(
			(side) =>
				`${SIDE_LETTER[side]} ${setLabel({
					...sides[side],
					displayWeightG: sides[side].weightG,
					assisted: set.assisted
				})}`
		).join(' · ');
	}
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
	const sides = set.sides;
	if (sides) {
		// `R 10 · L 5 kg` over `× 10 · 12`.
		const parts = SIDE_ORDER.map((side) =>
			setParts({ ...sides[side], displayWeightG: sides[side].weightG, assisted: set.assisted })
		);
		const loaded = parts.some((part) => part.load);
		return {
			load: loaded
				? SIDE_ORDER.map(
						(side, index) =>
							`${SIDE_LETTER[side]} ${(parts[index].load ?? '0 kg').replace(/ kg$/, '')}`
					).join(' · ') + ' kg'
				: null,
			amount: loaded
				? `${set.durationSeconds === null ? '× ' : ''}${parts.map((part) => part.amount.replace(/^× /, '')).join(' · ')}`
				: SIDE_ORDER.map((side, index) => `${SIDE_LETTER[side]} ${parts[index].amount}`).join(' · ')
		};
	}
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
