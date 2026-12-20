// Personal bests per exercise, and which of them a new set beats. Sets done one side at a
// time are compared side by side, so a weaker left arm gets its own records.

import { plainClone } from './clone';
import { epley1RM } from './oneRM';
import { longestBout } from './set-entry';
import { SIDE_LABEL, SIDE_ORDER, type SetSides, type SideName } from './sides';

export type RecordSet = {
	type?: string;
	displayWeightG: number | null;
	reps: number | null;
	durationSeconds: number | null;
	bouts?: number[] | null;
	sides?: SetSides | null;
};

export type Best = {
	/** How many sets went into this best; nothing to beat while it is 0. */
	sets: number;
	estimated1rmG: number;
	maxWeightG: number;
	maxReps: number;
	maxDurationSeconds: number;
	leastAssistanceG: number | null;
	repsAtLeastAssistance: number;
};

export type Bests = Record<'all' | SideName, Best>;

export type RecordKind = 'weight' | 'e1rm' | 'reps' | 'duration' | 'assistance';

export type NewRecord = {
	side: SideName | null;
	kind: RecordKind;
	/** `Heaviest yet`, `Left · Most reps yet`. */
	label: string;
};

type Options = { assisted: boolean };

/** One side's effort, or the whole set when both sides were done together. */
type Effort = { weightG: number; reps: number | null; durationSeconds: number };

const KIND_LABEL: Record<RecordKind, string> = {
	weight: 'Heaviest yet',
	e1rm: 'Best estimated 1RM',
	reps: 'Most reps yet',
	duration: 'Longest yet',
	assistance: 'Least assistance yet'
};

function emptyBest(): Best {
	return {
		sets: 0,
		estimated1rmG: 0,
		maxWeightG: 0,
		maxReps: 0,
		maxDurationSeconds: 0,
		leastAssistanceG: null,
		repsAtLeastAssistance: 0
	};
}

export function emptyBests(): Bests {
	return { all: emptyBest(), left: emptyBest(), right: emptyBest() };
}

/** Warm-ups are not attempts at a best. */
function counts(set: RecordSet) {
	return set.type !== 'warmup';
}

function efforts(set: RecordSet): { side: SideName | null; effort: Effort }[] {
	if (set.sides) {
		const sides = set.sides;
		return SIDE_ORDER.map((side) => ({
			side,
			effort: {
				weightG: sides[side].weightG,
				reps: sides[side].reps,
				durationSeconds: sides[side].durationSeconds ?? 0
			}
		}));
	}
	return [
		{
			side: null,
			effort: {
				weightG: set.displayWeightG ?? 0,
				// A rest-paused set ("5+3+2") is judged by its biggest unbroken part.
				reps: set.reps === null ? null : set.bouts?.length ? Math.max(...set.bouts) : set.reps,
				durationSeconds: longestBout({
					durationSeconds: set.durationSeconds,
					bouts: set.bouts ?? null
				})
			}
		}
	];
}

function estimate(effort: Effort, options: Options) {
	if (effort.reps === null || options.assisted || effort.weightG <= 0) return 0;
	return epley1RM(effort.weightG, effort.reps) ?? 0;
}

function add(best: Best, effort: Effort, options: Options) {
	best.sets += 1;
	best.maxWeightG = Math.max(best.maxWeightG, effort.weightG);
	best.maxReps = Math.max(best.maxReps, effort.reps ?? 0);
	best.maxDurationSeconds = Math.max(best.maxDurationSeconds, effort.durationSeconds);
	best.estimated1rmG = Math.max(best.estimated1rmG, estimate(effort, options));
	if (options.assisted && effort.reps !== null) {
		const least = best.leastAssistanceG;
		if (least === null || effort.weightG < least) {
			best.leastAssistanceG = effort.weightG;
			best.repsAtLeastAssistance = effort.reps;
		} else if (effort.weightG === least) {
			best.repsAtLeastAssistance = Math.max(best.repsAtLeastAssistance, effort.reps);
		}
	}
}

/** Adds a set to the bests. One-sided sets count for their side and for the exercise. */
export function addToBests(bests: Bests, set: RecordSet, options: Options) {
	if (!counts(set)) return;
	for (const { side, effort } of efforts(set)) {
		add(bests.all, effort, options);
		if (side) add(bests[side], effort, options);
	}
}

/** The first best an effort beats, most notable first. */
function beaten(best: Best, effort: Effort, options: Options): RecordKind | null {
	if (best.sets === 0) return null;
	if (effort.reps === null) {
		return effort.durationSeconds > best.maxDurationSeconds ? 'duration' : null;
	}
	if (effort.reps <= 0) return null;
	if (options.assisted) {
		const least = best.leastAssistanceG;
		if (least === null) return null;
		if (effort.weightG < least) return 'assistance';
		return effort.weightG === least && effort.reps > best.repsAtLeastAssistance ? 'reps' : null;
	}
	if (effort.weightG <= 0) return effort.reps > best.maxReps ? 'reps' : null;
	if (effort.weightG > best.maxWeightG) return 'weight';
	return estimate(effort, options) > best.estimated1rmG ? 'e1rm' : null;
}

/**
 * The bests a set beats. Nothing is a record the first time an exercise is done; a
 * one-sided set is compared with earlier one-sided sets of the same side.
 */
export function newRecords(bests: Bests, set: RecordSet, options: Options): NewRecord[] {
	if (!counts(set)) return [];
	return efforts(set).flatMap(({ side, effort }) => {
		const kind = beaten(side ? bests[side] : bests.all, effort, options);
		if (!kind) return [];
		return [
			{ side, kind, label: side ? `${SIDE_LABEL[side]} · ${KIND_LABEL[kind]}` : KIND_LABEL[kind] }
		];
	});
}

/** Replays sets in order and returns the records each one set. */
export function recordsInOrder<T extends RecordSet>(
	before: Bests,
	sets: T[],
	options: Options
): NewRecord[][] {
	const bests = plainClone(before);
	return sets.map((set) => {
		const records = newRecords(bests, set, options);
		addToBests(bests, set, options);
		return records;
	});
}
