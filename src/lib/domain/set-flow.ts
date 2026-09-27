// The set-by-set flow of a workout: what to prefill for the next set, when an exercise is
// done, and which exercise comes after it.

export type FlowSet = {
	reps: number | null;
	durationSeconds: number | null;
	displayWeightG: number | null;
};

export type FlowTarget = {
	setCount: number;
	minReps: number | null;
	maxReps: number | null;
	durationSeconds?: number | null;
};

export type FlowExercise = {
	id: string;
	name: string;
	planned?: boolean;
	isSkipped: number;
	continuedBy?: string | null;
	target: FlowTarget | null;
	sets: unknown[];
};

export type ExerciseStatus = 'todo' | 'started' | 'done' | 'skipped' | 'switched';

/** The values to prefill for the next set. Null means nothing to go on. */
export type SetSuggestion = {
	weightG: number | null;
	reps: number | null;
	durationSeconds: number | null;
};

const DEFAULT_WEIGHT_STEP_G = 2500;
const DUMBBELL_WEIGHT_STEP_G = 1000;

/**
 * Repeats the latest set done today; before the first set, the same set from last session;
 * failing that, the top of the target range.
 */
export function suggestNextSet(
	done: FlowSet[],
	previous: FlowSet[],
	target: FlowTarget | null
): SetSuggestion {
	const source = done.at(-1) ?? previous[0] ?? null;
	if (source) {
		return {
			weightG: source.displayWeightG || null,
			reps: source.reps,
			durationSeconds: source.durationSeconds
		};
	}
	return {
		weightG: null,
		reps: target ? (target.maxReps ?? target.minReps) : null,
		durationSeconds: target?.durationSeconds ?? null
	};
}

/** How much one tap of − or + changes the weight. */
export function weightStepG(loadType: string): number {
	return loadType === 'dumbbell' ? DUMBBELL_WEIGHT_STEP_G : DEFAULT_WEIGHT_STEP_G;
}

/** Steps a typed number up or down, never below zero. Unreadable text counts as zero. */
export function stepValue(value: string, step: number, direction: 1 | -1): string {
	const current = Number(value.trim().replace(',', '.'));
	const base = Number.isFinite(current) ? current : 0;
	const next = Math.max(0, Math.round((base + direction * step) * 100) / 100);
	return String(next);
}

/** Sets done so far, counting those saved on this device but not yet synced. */
export function doneCount(exercise: FlowExercise, pendingCounts: Record<string, number>) {
	return exercise.sets.length + (pendingCounts[exercise.id] ?? 0);
}

export function exerciseStatus(
	exercise: FlowExercise,
	pendingCounts: Record<string, number>
): ExerciseStatus {
	if (exercise.isSkipped === 1) return 'skipped';
	if (exercise.continuedBy) return 'switched';
	const done = doneCount(exercise, pendingCounts);
	if (exercise.target && done >= exercise.target.setCount) return 'done';
	return done > 0 ? 'started' : 'todo';
}

/**
 * The planned exercise to do after `currentId`: the next unfinished one in plan order,
 * wrapping round to any left earlier. Null when every planned exercise is finished.
 */
export function nextExercise<T extends FlowExercise>(
	exercises: T[],
	currentId: string,
	pendingCounts: Record<string, number>
): T | null {
	const planned = exercises.filter((exercise) => exercise.planned !== false);
	const index = planned.findIndex((exercise) => exercise.id === currentId);
	const ordered =
		index === -1 ? planned : [...planned.slice(index + 1), ...planned.slice(0, index)];
	return (
		ordered.find((exercise) =>
			['todo', 'started'].includes(exerciseStatus(exercise, pendingCounts))
		) ?? null
	);
}
