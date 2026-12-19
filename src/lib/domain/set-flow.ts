// The set-by-set flow of a workout: what to prefill for the next set, when an exercise is
// done, and which exercise comes after it.

import type { SetSides } from './sides';

export type FlowSet = {
	type?: string;
	reps: number | null;
	durationSeconds: number | null;
	displayWeightG: number | null;
	sides?: SetSides | null;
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
	/** Exercises sharing a group are a superset: done in turns, resting after each round. */
	supersetGroup?: string | null;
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
	/** Each side's values, when the set it repeats was done one side at a time. */
	sides: SetSides | null;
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
	const firstWorkingPrev = previous.find((set) => set.type !== 'warmup') ?? previous[0];
	const source = done.at(-1) ?? firstWorkingPrev ?? null;
	if (source) {
		return {
			weightG: source.displayWeightG || null,
			reps: source.reps,
			durationSeconds: source.durationSeconds,
			sides: source.sides ?? null
		};
	}
	return {
		weightG: null,
		reps: target ? (target.maxReps ?? target.minReps) : null,
		durationSeconds: target?.durationSeconds ?? null,
		sides: null
	};
}

/** How much one tap of − or + changes the weight. */
export function weightStepG(loadType: string): number {
	return loadType === 'dumbbell_per_hand' ? DUMBBELL_WEIGHT_STEP_G : DEFAULT_WEIGHT_STEP_G;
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

/**
 * Where a superset goes after a set of `currentId` (counted in `pendingCounts` or its sets):
 * straight on to a partner that is a set behind, with no rest; or, the round done, back to
 * the first unfinished exercise of the superset after resting. Null outside a superset, or
 * when the rest of it is finished.
 */
export function supersetStep<T extends FlowExercise>(
	exercises: T[],
	currentId: string,
	pendingCounts: Record<string, number>
): { next: T; rest: boolean } | null {
	const current = exercises.find((exercise) => exercise.id === currentId);
	if (!current?.supersetGroup) return null;
	const isOpen = (exercise: T) =>
		['todo', 'started'].includes(exerciseStatus(exercise, pendingCounts));
	const members = exercises.filter((exercise) => exercise.supersetGroup === current.supersetGroup);
	const index = members.indexOf(current);
	// Partners after this one come first, so A → B → C goes round in plan order.
	const others = [...members.slice(index + 1), ...members.slice(0, index)].filter(isOpen);
	const done = doneCount(current, pendingCounts);
	const behind = others.find((exercise) => doneCount(exercise, pendingCounts) < done);
	if (behind) return { next: behind, rest: false };
	const first = members.find((exercise) => exercise === current || isOpen(exercise));
	if (!first || first === current || !isOpen(first)) return null;
	return { next: first, rest: true };
}

/**
 * Exercises that could be done instead of `currentId` right now (its machine is taken):
 * every unfinished one in plan order, then those added on the day and not started yet.
 * `skipId` leaves out one already offered, such as the suggested next exercise.
 */
export function otherOpenExercises<T extends FlowExercise>(
	exercises: T[],
	currentId: string,
	pendingCounts: Record<string, number>,
	skipId: string | null = null
): T[] {
	const open = (exercise: T) =>
		exercise.id !== currentId &&
		exercise.id !== skipId &&
		['todo', 'started'].includes(exerciseStatus(exercise, pendingCounts));
	return [
		...exercises.filter((exercise) => exercise.planned !== false && open(exercise)),
		...exercises.filter(
			(exercise) =>
				exercise.planned === false && open(exercise) && doneCount(exercise, pendingCounts) === 0
		)
	];
}
