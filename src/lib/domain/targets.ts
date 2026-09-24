// Compares what was done in a set with what the plan prescribed for it.

type SetDone = { reps: number | null; durationSeconds: number | null; bouts?: number[] | null };
type SetTarget = { minReps: number | null; maxReps: number | null; durationSeconds: number | null };

/**
 * True when the set reached its target (at least the bottom of the rep range, or the full time),
 * false when it fell short, null when there is nothing to compare. A set broken into bouts never
 * meets its target: 10+10+10 s is not a 30 s hold.
 */
export function setMeetsTarget(set: SetDone, target: SetTarget | null): boolean | null {
	if (!target) return null;
	const broken = Boolean(set.bouts && set.bouts.length > 1);
	if (target.durationSeconds !== null) {
		if (set.durationSeconds === null) return null;
		return !broken && set.durationSeconds >= target.durationSeconds;
	}
	if (target.minReps !== null) {
		if (set.reps === null) return null;
		return !broken && set.reps >= target.minReps;
	}
	return null;
}
