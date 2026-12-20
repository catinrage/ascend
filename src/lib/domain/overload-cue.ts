import { isAssisted } from './assisted';
import { formatDuration } from './duration';
import { weightStepG } from './set-flow';
import { SIDE_LETTER, SIDE_ORDER, type SetSides } from './sides';

export interface RecentSessionSetInput {
	id?: string;
	position?: number;
	type: string;
	loadType?: string;
	reps: number | null;
	durationSeconds: number | null;
	bouts?: number[] | null;
	displayWeightG: number | null;
	rir?: number | null;
	sides?: SetSides | null;
}

export interface RecentSessionInput {
	sessionId: string;
	startedAt: number;
	endedAt?: number | null;
	name: string;
	kind?: string;
	sets: RecentSessionSetInput[];
}

export interface OverloadTargetInput {
	setCount: number;
	minReps: number | null;
	maxReps: number | null;
	durationSeconds?: number | null;
	targetRir?: number | null;
}

export interface RecentSessionSetPill {
	index: number;
	label: string;
	rirLabel: string | null;
}

export interface RecentSessionDisplay {
	sessionId: string;
	dateLabel: string;
	workoutName: string;
	sets: RecentSessionSetPill[];
	warmupCount: number;
}

export interface OverloadTrySuggestion {
	label: string;
	weightG: number | null;
	reps: number | null;
	durationSeconds: number | null;
	sides: SetSides | null;
}

export interface OverloadCue {
	tone: 'overload' | 'build' | 'steady';
	badge: string;
	summary: string;
	trySet: OverloadTrySuggestion | null;
	sessions: RecentSessionDisplay[];
	lastSummaryCompact: string;
}

const ASSIST_SIGN = '−';

const formatKg = (grams: number) => `${Math.round(grams / 10) / 100} kg`;

function formatDateLabel(startedAt: number, now: number): string {
	if (!startedAt || startedAt <= 0) return 'Last time';
	const nowDate = new Date(now);
	const todayStart = new Date(
		nowDate.getFullYear(),
		nowDate.getMonth(),
		nowDate.getDate()
	).getTime();
	const target = new Date(startedAt);
	const targetStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
	const diffDays = Math.round((todayStart - targetStart) / 86_400_000);
	if (diffDays === 0) return 'Today';
	if (diffDays === 1) return 'Yesterday';
	if (diffDays > 1 && diffDays < 14) return `${diffDays}d ago`;
	return target.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function unbrokenReps(set: RecentSessionSetInput): number {
	return set.bouts?.length ? Math.max(...set.bouts) : (set.reps ?? 0);
}

function formatBoutTimes(bouts: number[]): string {
	return bouts.every((bout) => bout < 60)
		? `${bouts.join('+')}s`
		: bouts.map(formatDuration).join('+');
}

function formatCompactSetPill(set: RecentSessionSetInput, assisted: boolean): string {
	const setAssisted = set.loadType ? isAssisted(set.loadType) : assisted;
	if (set.sides) {
		return SIDE_ORDER.map((side) => {
			const s = set.sides![side];
			const inner = formatCompactSetPill(
				{
					type: set.type,
					loadType: set.loadType,
					reps: s.reps,
					durationSeconds: s.durationSeconds,
					displayWeightG: s.weightG
				},
				setAssisted
			);
			return `${SIDE_LETTER[side]} ${inner}`;
		}).join(' · ');
	}

	const bouts = set.bouts && set.bouts.length > 1 ? set.bouts : null;
	const weightG = set.displayWeightG ?? 0;
	const load = weightG > 0 ? `${setAssisted ? ASSIST_SIGN : ''}${formatKg(weightG)}` : null;

	if (set.durationSeconds !== null) {
		const time = bouts ? formatBoutTimes(bouts) : formatDuration(set.durationSeconds);
		return load ? `${load} · ${time}` : time;
	}

	const reps = bouts ? bouts.join('+') : String(set.reps ?? '—');
	return load ? `${load} × ${reps}` : `${reps} reps`;
}

function setClearedReps(set: RecentSessionSetInput, minGoal: number, minWeightG: number): boolean {
	if (set.sides) {
		const right = set.sides.right;
		const left = set.sides.left;
		return (
			(right.reps ?? 0) >= minGoal &&
			(left.reps ?? 0) >= minGoal &&
			Math.max(right.weightG, left.weightG) >= minWeightG
		);
	}
	return (set.displayWeightG ?? 0) >= minWeightG && unbrokenReps(set) >= minGoal;
}

export function evaluateOverloadCue(input: {
	recentSessions: RecentSessionInput[];
	target: OverloadTargetInput | null;
	loadType: string;
	measure: string;
	now?: number;
}): OverloadCue | null {
	const nonEmpty = input.recentSessions.filter((s) => s.sets.length > 0).slice(0, 3);
	if (nonEmpty.length === 0) return null;

	const now = input.now ?? Date.now();
	const timed = input.measure === 'duration';
	const assisted = !timed && isAssisted(input.loadType);
	const stepG = weightStepG(input.loadType);

	const unloaded =
		!timed &&
		!assisted &&
		nonEmpty.every((session) =>
			session.sets.every(
				(set) =>
					(set.displayWeightG ?? 0) <= 0 &&
					(set.sides?.right.weightG ?? 0) <= 0 &&
					(set.sides?.left.weightG ?? 0) <= 0
			)
		);

	const sessions: RecentSessionDisplay[] = nonEmpty.map((session) => {
		const working = session.sets.filter((set) => set.type !== 'warmup');
		const warmupCount = session.sets.length - working.length;
		const displaySets = working.length > 0 ? working : session.sets;
		return {
			sessionId: session.sessionId,
			dateLabel: formatDateLabel(session.startedAt, now),
			workoutName: session.name,
			warmupCount,
			sets: displaySets.map((set, index) => ({
				index,
				label: formatCompactSetPill(set, assisted),
				rirLabel: set.rir !== null && set.rir !== undefined ? `${set.rir} RIR` : null
			}))
		};
	});

	const firstWorking = nonEmpty[0].sets.filter((set) => set.type !== 'warmup');
	const latest = firstWorking.length > 0 ? firstWorking : nonEmpty[0].sets;
	const target = input.target;

	let tone: OverloadCue['tone'] = 'build';
	let badge = 'Build reps';
	let summary = '';
	let trySet: OverloadTrySuggestion | null = null;

	if (timed) {
		const goalSec = target?.durationSeconds ?? null;
		const requiredSets = target ? Math.max(1, target.setCount) : latest.length;
		if (
			goalSec !== null &&
			latest.length >= requiredSets &&
			latest.slice(0, requiredSets).every((set) => (set.durationSeconds ?? 0) >= goalSec)
		) {
			const nextSec = goalSec + (goalSec >= 60 ? 10 : 5);
			tone = 'overload';
			badge = 'Extend hold';
			summary = `Cleared ${requiredSets} × ${formatDuration(goalSec)} — try ${formatDuration(nextSec)} holds today.`;
			trySet = {
				label: `Try ${formatDuration(nextSec)}`,
				weightG: latest[0].displayWeightG || null,
				reps: null,
				durationSeconds: nextSec,
				sides: null
			};
		} else {
			tone = 'build';
			badge = 'Extend time';
			summary = "Match last session's holds and push +5s on your final set.";
		}
	} else if (assisted) {
		const baseAssistG = Math.min(...latest.map((set) => set.displayWeightG ?? 0));
		const goalReps = target ? (target.maxReps ?? target.minReps ?? 10) : 12;
		const floorReps = target?.minReps ?? Math.max(6, goalReps - 2);
		const requiredSets = target ? Math.max(1, target.setCount) : Math.max(2, latest.length);
		if (
			baseAssistG > 0 &&
			latest.length >= requiredSets &&
			latest
				.slice(0, requiredSets)
				.every((set) => (set.displayWeightG ?? 0) <= baseAssistG && (set.reps ?? 0) >= goalReps)
		) {
			const nextAssistG = Math.max(0, baseAssistG - stepG);
			tone = 'overload';
			badge = 'Reduce assistance';
			summary =
				nextAssistG === 0
					? `Cleared ${requiredSets} × ${goalReps} at ${ASSIST_SIGN}${formatKg(baseAssistG)} — try unassisted sets.`
					: `Cleared ${requiredSets} × ${goalReps} at ${ASSIST_SIGN}${formatKg(baseAssistG)} — try ${ASSIST_SIGN}${formatKg(nextAssistG)} assist.`;
			trySet = {
				label: nextAssistG === 0 ? 'Try unassisted' : `Try ${ASSIST_SIGN}${formatKg(nextAssistG)}`,
				weightG: nextAssistG,
				reps: floorReps,
				durationSeconds: null,
				sides: null
			};
		} else {
			tone = 'build';
			badge = 'Build reps';
			summary =
				baseAssistG > 0
					? `Stay at ${ASSIST_SIGN}${formatKg(baseAssistG)} assist and build toward ${goalReps} reps.`
					: 'Build unassisted reps per set.';
		}
	} else if (unloaded) {
		const goalReps = target ? (target.maxReps ?? target.minReps) : null;
		const requiredSets = target ? Math.max(1, target.setCount) : latest.length;
		if (
			goalReps !== null &&
			latest.length >= requiredSets &&
			latest.slice(0, requiredSets).every((set) => (set.reps ?? 0) >= goalReps)
		) {
			const nextReps = goalReps + 2;
			tone = 'overload';
			badge = 'Add reps';
			summary = `Cleared ${requiredSets} × ${goalReps} last time — aim for ${nextReps} reps per set.`;
			trySet = {
				label: `Try ${nextReps} reps`,
				weightG: null,
				reps: nextReps,
				durationSeconds: null,
				sides: null
			};
		} else {
			tone = 'build';
			badge = 'Build reps';
			summary = 'Aim to add 1–2 reps over last session.';
		}
	} else {
		const first = latest[0];
		const baseWeightG = first.sides
			? Math.max(first.sides.right.weightG, first.sides.left.weightG)
			: (first.displayWeightG ?? 0);

		if (target && (target.maxReps !== null || target.minReps !== null)) {
			const goalReps = target.maxReps ?? target.minReps ?? 8;
			const floorReps = target.minReps ?? goalReps;
			const requiredSets = Math.max(1, target.setCount);

			if (
				baseWeightG > 0 &&
				latest.length >= requiredSets &&
				latest.slice(0, requiredSets).every((set) => setClearedReps(set, goalReps, baseWeightG))
			) {
				const nextWeightG = baseWeightG + stepG;
				const nextSides = first.sides
					? {
							right: {
								weightG: first.sides.right.weightG + stepG,
								reps: floorReps,
								durationSeconds: null
							},
							left: {
								weightG: first.sides.left.weightG + stepG,
								reps: floorReps,
								durationSeconds: null
							}
						}
					: null;
				tone = 'overload';
				badge = 'Ready to overload';
				summary = `Hit ${formatKg(baseWeightG)} across ${requiredSets} × ${goalReps} last time — step up to ${formatKg(nextWeightG)} today.`;
				trySet = {
					label:
						floorReps < goalReps
							? `Try ${formatKg(nextWeightG)} × ${floorReps}`
							: `Try ${formatKg(nextWeightG)}`,
					weightG: nextWeightG,
					reps: floorReps,
					durationSeconds: null,
					sides: nextSides
				};
			} else if (latest.filter((set) => (set.reps ?? 0) < floorReps).length > latest.length / 2) {
				tone = 'steady';
				badge = 'Consolidate load';
				summary = `Hold ${formatKg(baseWeightG)} and lock in clean sets of ${floorReps}+ reps.`;
			} else {
				const repsList = latest
					.slice(0, 4)
					.map((set) => set.reps ?? 0)
					.join(', ');
				tone = 'build';
				badge = 'Build reps';
				summary = `Stay at ${formatKg(baseWeightG)} — beat ${repsList} reps toward ${requiredSets} × ${goalReps}.`;
			}
		} else if (
			baseWeightG > 0 &&
			latest.length >= 2 &&
			latest.every((set) => setClearedReps(set, 12, baseWeightG))
		) {
			const nextWeightG = baseWeightG + stepG;
			const nextReps = 8;
			const nextSides = first.sides
				? {
						right: {
							weightG: first.sides.right.weightG + stepG,
							reps: nextReps,
							durationSeconds: null
						},
						left: {
							weightG: first.sides.left.weightG + stepG,
							reps: nextReps,
							durationSeconds: null
						}
					}
				: null;
			tone = 'overload';
			badge = 'Ready to overload';
			summary = `Cleared 12+ reps across all sets at ${formatKg(baseWeightG)} — consider ${formatKg(nextWeightG)}.`;
			trySet = {
				label: `Try ${formatKg(nextWeightG)}`,
				weightG: nextWeightG,
				reps: nextReps,
				durationSeconds: null,
				sides: nextSides
			};
		} else {
			tone = 'build';
			badge = 'Beat last session';
			summary =
				baseWeightG > 0
					? `Match ${formatKg(baseWeightG)} and aim for +1 rep on at least one set.`
					: "Aim to beat last session's reps or load.";
		}
	}

	return {
		tone,
		badge,
		summary,
		trySet,
		sessions,
		lastSummaryCompact: sessions[0].sets[0]?.label ?? ''
	};
}
