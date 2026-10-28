// Plain observations from the training log: what went up, what has stalled, how long
// workouts take, where bodyweight is heading. Facts only, never a prescription; the coach
// runs the program.

import { formatDuration } from './duration';
import { epley1RM } from './oneRM';

export type TopSet = { weightG: number; reps: number | null; durationSeconds: number | null };

export type ExerciseHistory = {
	exerciseId: string;
	name: string;
	/** The weight is assistance: less of it is progress. */
	assisted: boolean;
	timed: boolean;
	/** Each finished workout's best set, oldest first. */
	sessions: { startedAt: number; top: TopSet }[];
};

export type Insight = {
	kind: 'rising' | 'stalled' | 'duration' | 'bodyweight';
	tone: 'good' | 'watch' | 'neutral';
	/** What it is about: an exercise name, `Workouts`, `Bodyweight`. */
	subject: string;
	text: string;
	exerciseId?: string;
};

const RISING_SESSIONS = 3;
const STALL_SESSIONS = 4;
const DURATION_WINDOW = 4;
const DURATION_CHANGE_MIN = 5;
const WEEK_MS = 7 * 86_400_000;
const BODYWEIGHT_MIN_ENTRIES = 3;
const BODYWEIGHT_CHANGE_MIN_G = 100;

const kg = (grams: number) => `${Math.round(grams / 100) / 10} kg`;

/** The best of a workout's sets: heaviest, least assisted or longest. */
export function topSet(sets: TopSet[], options: { assisted: boolean; timed: boolean }) {
	let best: TopSet | null = null;
	for (const set of sets) {
		if (!best || score(set, options) > score(best, options)) best = set;
	}
	return best;
}

function score(set: TopSet, options: { assisted: boolean; timed: boolean }) {
	if (options.timed) return (set.durationSeconds ?? 0) * 1_000_000 + set.weightG;
	if (options.assisted) return -set.weightG * 1000 + (set.reps ?? 0);
	return set.weightG * 1000 + (set.reps ?? 0);
}

/** The number to compare progress by: the load moved, or time held. */
function amount(top: TopSet, history: ExerciseHistory) {
	if (history.timed) return top.durationSeconds ?? 0;
	if (history.assisted) return -top.weightG;
	// Unloaded work progresses by reps.
	return top.weightG > 0 ? top.weightG : (top.reps ?? 0) / 1_000_000;
}

function strength(top: TopSet, history: ExerciseHistory) {
	if (history.timed) return top.durationSeconds ?? 0;
	if (history.assisted) return -top.weightG * 1000 + (top.reps ?? 0);
	if (top.weightG <= 0) return top.reps ?? 0;
	return epley1RM(top.weightG, Math.min(Math.max(top.reps ?? 1, 1), 12)) ?? top.weightG;
}

function describe(top: TopSet, history: ExerciseHistory) {
	if (history.timed) {
		const time = formatDuration(top.durationSeconds ?? 0);
		return top.weightG ? `${kg(top.weightG)} · ${time}` : time;
	}
	if (top.weightG <= 0) return `${top.reps ?? 0} reps`;
	return `${history.assisted ? '−' : ''}${kg(top.weightG)} × ${top.reps ?? 0}`;
}

function value(top: TopSet, history: ExerciseHistory) {
	if (history.timed) return formatDuration(top.durationSeconds ?? 0);
	if (top.weightG <= 0) return `${top.reps ?? 0}`;
	return `${Math.round(top.weightG / 100) / 10}`;
}

/** `Lat Pulldown: 65 → 67.5 → 70 kg over the last 3 workouts.` */
function rising(history: ExerciseHistory): Insight | null {
	const recent = history.sessions.slice(-RISING_SESSIONS);
	if (recent.length < RISING_SESSIONS) return null;
	for (let index = 1; index < recent.length; index += 1) {
		if (amount(recent[index].top, history) <= amount(recent[index - 1].top, history)) return null;
	}
	const unit = history.timed ? '' : recent[0].top.weightG > 0 ? ' kg' : ' reps';
	const steps = recent.map((session) => value(session.top, history)).join(' → ');
	return {
		kind: 'rising',
		tone: 'good',
		subject: history.name,
		exerciseId: history.exerciseId,
		text: `${history.assisted ? 'Assistance ' : ''}${steps}${unit} over the last ${RISING_SESSIONS} workouts.`
	};
}

/** `Bench Press has not beaten 60 kg × 8 in 4 workouts.` */
function stalled(history: ExerciseHistory): Insight | null {
	const sessions = history.sessions;
	if (sessions.length <= STALL_SESSIONS) return null;
	let bestIndex = 0;
	for (let index = 1; index < sessions.length; index += 1) {
		if (strength(sessions[index].top, history) > strength(sessions[bestIndex].top, history)) {
			bestIndex = index;
		}
	}
	const since = sessions.length - 1 - bestIndex;
	if (since < STALL_SESSIONS) return null;
	return {
		kind: 'stalled',
		tone: 'watch',
		subject: history.name,
		exerciseId: history.exerciseId,
		text: `No better than ${describe(sessions[bestIndex].top, history)} in the last ${since} workouts.`
	};
}

/** `Workouts averaged 74 min lately, up from 62 min.` */
function durationTrend(workouts: { startedAt: number; minutes: number }[]): Insight | null {
	if (workouts.length < DURATION_WINDOW * 2) return null;
	const sorted = [...workouts].sort((a, b) => a.startedAt - b.startedAt);
	const mean = (items: typeof sorted) =>
		Math.round(items.reduce((total, item) => total + item.minutes, 0) / items.length);
	const recent = mean(sorted.slice(-DURATION_WINDOW));
	const before = mean(sorted.slice(-DURATION_WINDOW * 2, -DURATION_WINDOW));
	if (Math.abs(recent - before) < DURATION_CHANGE_MIN) return null;
	return {
		kind: 'duration',
		tone: 'neutral',
		subject: 'Workouts',
		text: `Your last ${DURATION_WINDOW} workouts averaged ${recent} min, ${recent > before ? 'up' : 'down'} from ${before} min.`
	};
}

/** `7-day average fell 0.4 kg from the week before.` */
function bodyweightTrend(entries: { measuredAt: number; weightG: number }[], now: number) {
	const week = (from: number, to: number) =>
		entries.filter((entry) => entry.measuredAt > from && entry.measuredAt <= to);
	const recent = week(now - WEEK_MS, now);
	const before = week(now - 2 * WEEK_MS, now - WEEK_MS);
	if (recent.length < BODYWEIGHT_MIN_ENTRIES || before.length < BODYWEIGHT_MIN_ENTRIES) return null;
	const mean = (items: typeof entries) =>
		items.reduce((total, item) => total + item.weightG, 0) / items.length;
	const change = mean(recent) - mean(before);
	if (Math.abs(change) < BODYWEIGHT_CHANGE_MIN_G) return null;
	return {
		kind: 'bodyweight',
		tone: 'neutral',
		subject: 'Bodyweight',
		text: `7-day average ${change > 0 ? 'rose' : 'fell'} ${kg(Math.abs(change))} from the week before, to ${kg(mean(recent))}.`
	} satisfies Insight;
}

/** Observations worth a glance, most useful first. */
export function trainingInsights(input: {
	exercises: ExerciseHistory[];
	workouts: { startedAt: number; minutes: number }[];
	bodyWeights: { measuredAt: number; weightG: number }[];
	now: number;
}): Insight[] {
	// Recently trained exercises first, so the list reflects the current program.
	const exercises = [...input.exercises].sort(
		(a, b) => (b.sessions.at(-1)?.startedAt ?? 0) - (a.sessions.at(-1)?.startedAt ?? 0)
	);
	const risingInsights = exercises.flatMap((history) => rising(history) ?? []);
	const stalledInsights = exercises.flatMap((history) => {
		if (risingInsights.some((insight) => insight.exerciseId === history.exerciseId)) return [];
		return stalled(history) ?? [];
	});
	return [
		...risingInsights,
		...stalledInsights,
		...[durationTrend(input.workouts), bodyweightTrend(input.bodyWeights, input.now)].filter(
			(insight): insight is Insight => insight !== null
		)
	];
}
