// Sets done one side at a time (a concentration curl with 10 kg on the right and 5 kg on
// the left) keep a weight and an amount for each side. The stronger side stands in for the
// set wherever one number is needed: suggestions, targets and one-rep-max estimates.

import { epley1RM } from './oneRM';

export type SideName = 'left' | 'right';

export type SideAmount = {
	weightG: number;
	/** Reps for counted sets; null when the set is timed. */
	reps: number | null;
	/** Seconds for timed sets; null when the set is counted. */
	durationSeconds: number | null;
};

export type SetSides = { left: SideAmount; right: SideAmount };

/** The per-side columns of a stored set. */
export type SideColumns = {
	weightLeftG?: number | null;
	weightRightG?: number | null;
	repsLeft?: number | null;
	repsRight?: number | null;
	durationLeftSeconds?: number | null;
	durationRightSeconds?: number | null;
};

/** Right first: most people start with their stronger side. */
export const SIDE_ORDER: SideName[] = ['right', 'left'];
export const SIDE_LETTER: Record<SideName, string> = { left: 'L', right: 'R' };
export const SIDE_LABEL: Record<SideName, string> = { left: 'Left', right: 'Right' };

/** The sides of a stored set, or null when both sides were done together. */
export function sidesOf(set: SideColumns): SetSides | null {
	const side = (weightG?: number | null, reps?: number | null, seconds?: number | null) => ({
		weightG: weightG ?? 0,
		reps: reps ?? null,
		durationSeconds: seconds ?? null
	});
	const left = side(set.weightLeftG, set.repsLeft, set.durationLeftSeconds);
	const right = side(set.weightRightG, set.repsRight, set.durationRightSeconds);
	const done = (amount: SideAmount) => amount.reps !== null || amount.durationSeconds !== null;
	return done(left) || done(right) ? { left, right } : null;
}

/** How strong one side's effort was, to pick the stronger side. Higher is stronger. */
function score(side: SideAmount, assisted: boolean): number {
	if (side.durationSeconds !== null) return side.durationSeconds * 1_000_000 + side.weightG;
	const reps = side.reps ?? 0;
	// Less assistance is harder; reps break ties.
	if (assisted) return -side.weightG * 1000 + reps;
	if (side.weightG <= 0) return reps;
	return (epley1RM(side.weightG, Math.min(Math.max(reps, 1), 12)) ?? side.weightG) * 1000 + reps;
}

export function strongerSide(sides: SetSides, assisted = false): SideName {
	return score(sides.left, assisted) > score(sides.right, assisted) ? 'left' : 'right';
}

/** The per-side columns to store; all empty for a set done with both sides together. */
export function sideColumns(sides: SetSides | null) {
	if (!sides) {
		return {
			weightLeftG: null,
			weightRightG: null,
			repsLeft: null,
			repsRight: null,
			durationLeftSeconds: null,
			durationRightSeconds: null
		};
	}
	return {
		weightLeftG: sides.left.weightG,
		weightRightG: sides.right.weightG,
		repsLeft: sides.left.reps,
		repsRight: sides.right.reps,
		durationLeftSeconds: sides.left.durationSeconds,
		durationRightSeconds: sides.right.durationSeconds
	};
}

/** Load moved in a set: weight × reps, added up over both sides of a one-sided set. */
export function setVolumeG(set: {
	reps: number | null;
	displayWeightG: number | null;
	sides?: SetSides | null;
}): number {
	const sides = set.sides;
	if (sides) {
		return SIDE_ORDER.reduce(
			(total, side) => total + sides[side].weightG * (sides[side].reps ?? 0),
			0
		);
	}
	return (set.displayWeightG ?? 0) * (set.reps ?? 0);
}
