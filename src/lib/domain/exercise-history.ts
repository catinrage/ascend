import { isAssisted } from './assisted';
import { formatDuration } from './duration';
import { epley1RM } from './oneRM';
import { addToBests, emptyBests, newRecords, type Bests, type NewRecord } from './records';
import { longestBout } from './set-entry';
import { SIDE_ORDER, setVolumeG, type SetSides } from './sides';

export type ExerciseProgressMode = 'loaded' | 'unloaded' | 'assisted' | 'timed';

export interface ProgressSetItem {
	id: string;
	position: number;
	type: string;
	loadType?: string;
	reps: number | null;
	durationSeconds: number | null;
	bouts: number[] | null;
	displayWeightG: number | null;
	rir: number | null;
	rpeX10: number | null;
	notes: string | null;
	plateConfigurationJson: string | null;
	estimated1rmG: number | null;
	sides: SetSides | null;
}

export interface ProgressSessionItem {
	id: string;
	kind: string;
	startedAt: number;
	endedAt: number | null;
	name: string;
	sets: ProgressSetItem[];
}

export interface ExerciseProgressInput {
	exercise: {
		id: string;
		name: string;
		loadType: string;
		measure: string;
		unilateral: boolean;
		category: string | null;
		equipmentCategory: string | null;
		primaryMuscles: string[];
	};
	/** Sessions ordered newest-first as returned by getExerciseProgress. */
	sessions: ProgressSessionItem[];
}

export interface EnrichedProgressSet extends ProgressSetItem {
	records: NewRecord[];
	/** 1-based ordinal within working (non-warmup) sets, or null for warmup sets. */
	workingNumber: number | null;
}

export interface SessionDelta {
	label: string;
	positive: boolean;
}

export interface EnrichedProgressSession {
	id: string;
	kind: string;
	startedAt: number;
	endedAt: number | null;
	name: string;
	sets: EnrichedProgressSet[];
	workingSetCount: number;
	warmupSetCount: number;
	volumeG: number;
	totalReps: number;
	totalDurationSeconds: number;
	topWeightG: number;
	leastAssistanceG: number | null;
	best1rmG: number;
	maxUnbrokenReps: number;
	longestHoldSeconds: number;
	topSetId: string | null;
	recordCount: number;
	delta: SessionDelta | null;
}

export interface ExerciseHighlight {
	label: string;
	value: string;
	sublabel: string;
}

export interface SideBalanceSummary {
	rightValueLabel: string;
	leftValueLabel: string;
	symmetryPercent: number;
	note: string;
}

export interface ExerciseChartPoint {
	label: string;
	value: number;
	trend?: number | null;
	detail?: string;
}

export interface ExerciseChartMetric {
	id: string;
	label: string;
	description: string;
	kind: 'line' | 'bar';
	unit: string;
	decimals: number;
	points: ExerciseChartPoint[];
}

export interface AnalyzedExerciseProgress {
	exercise: ExerciseProgressInput['exercise'];
	mode: ExerciseProgressMode;
	assisted: boolean;
	timed: boolean;
	unloaded: boolean;
	bests: Bests;
	totalWorkingSets: number;
	totalWarmupSets: number;
	lastTrainedAt: number | null;
	highlights: ExerciseHighlight[];
	sideBalance: SideBalanceSummary | null;
	charts: ExerciseChartMetric[];
	/** Enriched sessions ordered newest-first for timeline display. */
	sessions: EnrichedProgressSession[];
}

function kgText(grams: number, decimals = 1): string {
	return `${(grams / 1000).toFixed(decimals)} kg`;
}

function setWeightMaxG(set: ProgressSetItem): number {
	if (set.sides) {
		return Math.max(set.sides.right.weightG, set.sides.left.weightG);
	}
	return set.displayWeightG ?? 0;
}

function setTotalReps(set: ProgressSetItem): number {
	if (set.sides) {
		return (set.sides.right.reps ?? 0) + (set.sides.left.reps ?? 0);
	}
	return set.reps ?? 0;
}

function setTotalDurationSeconds(set: ProgressSetItem): number {
	if (set.sides) {
		return Math.max(set.sides.right.durationSeconds ?? 0, set.sides.left.durationSeconds ?? 0);
	}
	return set.durationSeconds ?? 0;
}

function setUnbrokenReps(set: ProgressSetItem): number {
	if (set.sides) {
		return Math.max(set.sides.right.reps ?? 0, set.sides.left.reps ?? 0);
	}
	return set.bouts?.length ? Math.max(...set.bouts) : (set.reps ?? 0);
}

function setLongestHoldSeconds(set: ProgressSetItem): number {
	if (set.sides) {
		return Math.max(set.sides.right.durationSeconds ?? 0, set.sides.left.durationSeconds ?? 0);
	}
	return longestBout({ durationSeconds: set.durationSeconds, bouts: set.bouts });
}

function setEstimated1rmG(set: ProgressSetItem, assisted: boolean): number {
	if (assisted) return 0;
	if (set.sides) {
		return Math.max(
			0,
			...SIDE_ORDER.map((side) => {
				const amount = set.sides![side];
				if (amount.reps === null || amount.weightG <= 0) return 0;
				return epley1RM(amount.weightG, amount.reps) ?? 0;
			})
		);
	}
	if (set.estimated1rmG && set.estimated1rmG > 0) return set.estimated1rmG;
	if (set.reps === null || set.displayWeightG === null || set.displayWeightG <= 0) return 0;
	return epley1RM(set.displayWeightG, setUnbrokenReps(set)) ?? 0;
}

function setStrengthScore(set: ProgressSetItem, mode: ExerciseProgressMode): number {
	if (mode === 'timed') {
		return setLongestHoldSeconds(set) * 1_000_000 + setWeightMaxG(set);
	}
	if (mode === 'assisted') {
		// Lower assistance weight is stronger; higher reps break ties.
		return -setWeightMaxG(set) * 1_000 + setUnbrokenReps(set);
	}
	if (mode === 'unloaded') {
		return setUnbrokenReps(set);
	}
	const e1rm = setEstimated1rmG(set, false);
	return e1rm * 1_000 + setWeightMaxG(set);
}

function computeDelta(
	current: Omit<EnrichedProgressSession, 'delta'>,
	previous: Omit<EnrichedProgressSession, 'delta'> | null,
	mode: ExerciseProgressMode
): SessionDelta | null {
	if (!previous) return null;

	if (mode === 'loaded') {
		const weightDiff = current.topWeightG - previous.topWeightG;
		if (weightDiff !== 0) {
			const kg = Math.abs(weightDiff) / 1000;
			const sign = weightDiff > 0 ? '+' : '−';
			return {
				label: `${sign}${Number.isInteger(kg) ? kg : kg.toFixed(1)} kg top`,
				positive: weightDiff > 0
			};
		}
		const volDiff = current.volumeG - previous.volumeG;
		if (Math.abs(volDiff) >= 1000) {
			const kg = Math.round(Math.abs(volDiff) / 1000);
			const sign = volDiff > 0 ? '+' : '−';
			return { label: `${sign}${kg} kg vol`, positive: volDiff > 0 };
		}
		return null;
	}

	if (mode === 'assisted') {
		if (current.leastAssistanceG === null || previous.leastAssistanceG === null) return null;
		const diff = current.leastAssistanceG - previous.leastAssistanceG;
		if (diff === 0) return null;
		const kg = Math.abs(diff) / 1000;
		const sign = diff > 0 ? '+' : '−';
		return {
			label: `${sign}${Number.isInteger(kg) ? kg : kg.toFixed(1)} kg assist`,
			positive: diff < 0
		};
	}

	if (mode === 'unloaded') {
		const bestDiff = current.maxUnbrokenReps - previous.maxUnbrokenReps;
		if (bestDiff !== 0) {
			const sign = bestDiff > 0 ? '+' : '−';
			return {
				label: `${sign}${Math.abs(bestDiff)} ${Math.abs(bestDiff) === 1 ? 'rep' : 'reps'} best`,
				positive: bestDiff > 0
			};
		}
		const totalDiff = current.totalReps - previous.totalReps;
		if (totalDiff !== 0) {
			const sign = totalDiff > 0 ? '+' : '−';
			return { label: `${sign}${Math.abs(totalDiff)} total reps`, positive: totalDiff > 0 };
		}
		return null;
	}

	const holdDiff = current.longestHoldSeconds - previous.longestHoldSeconds;
	if (holdDiff !== 0) {
		const sign = holdDiff > 0 ? '+' : '−';
		return { label: `${sign}${Math.abs(holdDiff)}s hold`, positive: holdDiff > 0 };
	}
	const totalDiff = current.totalDurationSeconds - previous.totalDurationSeconds;
	if (totalDiff !== 0) {
		const sign = totalDiff > 0 ? '+' : '−';
		return { label: `${sign}${Math.abs(totalDiff)}s total`, positive: totalDiff > 0 };
	}
	return null;
}

function withRollingTrend(points: ExerciseChartPoint[]): ExerciseChartPoint[] {
	if (points.length < 4) return points;
	return points.map((point, index) => {
		const start = Math.max(0, index - 2);
		const slice = points.slice(start, index + 1);
		const avg = slice.reduce((sum, item) => sum + item.value, 0) / slice.length;
		return { ...point, trend: avg };
	});
}

function formatChartDate(startedAt: number): string {
	return new Date(startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function pluralSessions(count: number): string {
	return `Across ${count} ${count === 1 ? 'session' : 'sessions'}`;
}

function detectMode(input: ExerciseProgressInput): ExerciseProgressMode {
	if (input.exercise.measure === 'duration') return 'timed';
	if (isAssisted(input.exercise.loadType)) return 'assisted';
	const hasAnyLoad = input.sessions.some((session) =>
		session.sets.some(
			(set) =>
				(set.displayWeightG ?? 0) > 0 ||
				(set.sides?.right.weightG ?? 0) > 0 ||
				(set.sides?.left.weightG ?? 0) > 0
		)
	);
	return hasAnyLoad ? 'loaded' : 'unloaded';
}

function buildSideBalance(bests: Bests, timed: boolean): SideBalanceSummary | null {
	if (bests.right.sets <= 0 || bests.left.sets <= 0) return null;

	const useE1rm = !timed && bests.right.estimated1rmG > 0 && bests.left.estimated1rmG > 0;
	const rightVal = useE1rm
		? bests.right.estimated1rmG
		: timed
			? bests.right.maxDurationSeconds
			: bests.right.maxReps;
	const leftVal = useE1rm
		? bests.left.estimated1rmG
		: timed
			? bests.left.maxDurationSeconds
			: bests.left.maxReps;

	if (rightVal <= 0 || leftVal <= 0) return null;

	const stronger = Math.max(rightVal, leftVal);
	const weaker = Math.min(rightVal, leftVal);
	const symmetryPercent = Math.round((weaker / stronger) * 100);

	const rightValueLabel = useE1rm
		? `${kgText(rightVal)} e1RM`
		: timed
			? formatDuration(rightVal)
			: `${rightVal} reps`;
	const leftValueLabel = useE1rm
		? `${kgText(leftVal)} e1RM`
		: timed
			? formatDuration(leftVal)
			: `${leftVal} reps`;

	let note = 'Sides are evenly matched.';
	if (rightVal !== leftVal && symmetryPercent < 98) {
		const leader = rightVal > leftVal ? 'Right' : 'Left';
		const gap = 100 - symmetryPercent;
		note = `${leader} side leads by ${gap}%.`;
	}

	return { rightValueLabel, leftValueLabel, symmetryPercent, note };
}

export function analyzeExerciseProgress(input: ExerciseProgressInput): AnalyzedExerciseProgress {
	const mode = detectMode(input);
	const timed = mode === 'timed';
	const assisted = mode === 'assisted';
	const unloaded = mode === 'unloaded';

	const chronological = input.sessions.slice().reverse();
	const bests = emptyBests();
	const enrichedChronological: EnrichedProgressSession[] = [];

	let totalWorkingSets = 0;
	let totalWarmupSets = 0;
	let bestRepsAtMaxWeight = 0;
	let maxWeightSeen = 0;
	let maxSessionVolumeG = 0;
	let maxSessionReps = 0;
	let lifetimeReps = 0;
	let maxSessionDurationSeconds = 0;
	let lifetimeDurationSeconds = 0;

	let previousSession: Omit<EnrichedProgressSession, 'delta'> | null = null;

	for (const session of chronological) {
		let workingOrdinal = 0;
		const enrichedSets: EnrichedProgressSet[] = session.sets.map((set) => {
			const isWarmup = set.type === 'warmup';
			const setAssisted = set.loadType ? isAssisted(set.loadType) : assisted;
			if (isWarmup) totalWarmupSets += 1;
			else {
				totalWorkingSets += 1;
				workingOrdinal += 1;
			}

			const records = newRecords(bests, set, { assisted: setAssisted });
			addToBests(bests, set, { assisted: setAssisted });

			if (!isWarmup) {
				const maxSetWeight = setWeightMaxG(set);
				const reps = setUnbrokenReps(set);
				if (maxSetWeight > maxWeightSeen) {
					maxWeightSeen = maxSetWeight;
					bestRepsAtMaxWeight = reps;
				} else if (maxSetWeight === maxWeightSeen) {
					bestRepsAtMaxWeight = Math.max(bestRepsAtMaxWeight, reps);
				}
			}

			return {
				...set,
				records,
				workingNumber: isWarmup ? null : workingOrdinal
			};
		});

		const workingSets = enrichedSets.filter((set) => set.type !== 'warmup');
		const warmupSetCount = enrichedSets.length - workingSets.length;
		const metricSets = workingSets.length > 0 ? workingSets : enrichedSets;

		const volumeG = workingSets.reduce(
			(sum, set) =>
				sum + ((set.loadType ? isAssisted(set.loadType) : assisted) ? 0 : setVolumeG(set)),
			0
		);
		const totalReps = workingSets.reduce((sum, set) => sum + setTotalReps(set), 0);
		const totalDurationSeconds = workingSets.reduce(
			(sum, set) => sum + setTotalDurationSeconds(set),
			0
		);
		const topWeightG = Math.max(0, ...metricSets.map(setWeightMaxG));
		const assistedMetricSets = metricSets.filter((set) =>
			set.loadType ? isAssisted(set.loadType) : assisted
		);
		const leastAssistanceG =
			assisted && assistedMetricSets.length > 0
				? Math.min(...assistedMetricSets.map((set) => setWeightMaxG(set)))
				: null;
		const best1rmG = Math.max(
			0,
			...metricSets.map((set) =>
				setEstimated1rmG(set, set.loadType ? isAssisted(set.loadType) : assisted)
			)
		);
		const maxUnbrokenReps = Math.max(0, ...metricSets.map(setUnbrokenReps));
		const longestHoldSeconds = Math.max(0, ...metricSets.map(setLongestHoldSeconds));
		const recordCount = enrichedSets.reduce((sum, set) => sum + set.records.length, 0);

		let topSetId: string | null = null;
		if (workingSets.length > 0) {
			let bestScore = -Infinity;
			for (const set of workingSets) {
				const score = setStrengthScore(set, mode);
				if (score > bestScore) {
					bestScore = score;
					topSetId = set.id;
				}
			}
		}

		maxSessionVolumeG = Math.max(maxSessionVolumeG, volumeG);
		maxSessionReps = Math.max(maxSessionReps, totalReps);
		lifetimeReps += totalReps;
		maxSessionDurationSeconds = Math.max(maxSessionDurationSeconds, totalDurationSeconds);
		lifetimeDurationSeconds += totalDurationSeconds;

		const base: Omit<EnrichedProgressSession, 'delta'> = {
			id: session.id,
			kind: session.kind,
			startedAt: session.startedAt,
			endedAt: session.endedAt,
			name: session.name,
			sets: enrichedSets,
			workingSetCount: workingSets.length,
			warmupSetCount,
			volumeG,
			totalReps,
			totalDurationSeconds,
			topWeightG,
			leastAssistanceG,
			best1rmG,
			maxUnbrokenReps,
			longestHoldSeconds,
			topSetId,
			recordCount
		};

		const delta = computeDelta(base, previousSession, mode);
		enrichedChronological.push({ ...base, delta });
		previousSession = base;
	}

	const sessionCount = enrichedChronological.length;
	let highlights: ExerciseHighlight[];
	if (mode === 'loaded') {
		highlights = [
			{
				label: 'Est. 1RM',
				value: bests.all.estimated1rmG > 0 ? kgText(bests.all.estimated1rmG) : '—',
				sublabel: 'Best single-set estimate'
			},
			{
				label: 'Heaviest load',
				value: kgText(bests.all.maxWeightG),
				sublabel: `Best reps: ${bestRepsAtMaxWeight} reps`
			},
			{
				label: 'Best volume',
				value: `${Math.round(maxSessionVolumeG / 1000).toLocaleString()} kg`,
				sublabel: 'Single session working load'
			},
			{
				label: 'Logged',
				value: `${totalWorkingSets} ${totalWorkingSets === 1 ? 'set' : 'sets'}`,
				sublabel: pluralSessions(sessionCount)
			}
		];
	} else if (mode === 'unloaded') {
		highlights = [
			{
				label: 'Best set',
				value: `${bests.all.maxReps} reps`,
				sublabel: 'Most unbroken reps'
			},
			{
				label: 'Best session',
				value: `${maxSessionReps} reps`,
				sublabel: 'Most reps in one workout'
			},
			{
				label: 'Lifetime reps',
				value: lifetimeReps.toLocaleString(),
				sublabel: 'Total working reps'
			},
			{
				label: 'Logged',
				value: `${totalWorkingSets} ${totalWorkingSets === 1 ? 'set' : 'sets'}`,
				sublabel: pluralSessions(sessionCount)
			}
		];
	} else if (mode === 'assisted') {
		highlights = [
			{
				label: 'Least assistance',
				value:
					bests.all.leastAssistanceG === null
						? '—'
						: bests.all.leastAssistanceG === 0
							? 'Unassisted'
							: `−${kgText(bests.all.leastAssistanceG)}`,
				sublabel:
					bests.all.leastAssistanceG !== null
						? `× ${bests.all.repsAtLeastAssistance} reps`
						: 'Lower is stronger'
			},
			{
				label: 'Most reps',
				value: `${bests.all.maxReps} reps`,
				sublabel: 'Best single set'
			},
			{
				label: 'Best session',
				value: `${maxSessionReps} reps`,
				sublabel: 'Most reps in one workout'
			},
			{
				label: 'Logged',
				value: `${totalWorkingSets} ${totalWorkingSets === 1 ? 'set' : 'sets'}`,
				sublabel: pluralSessions(sessionCount)
			}
		];
	} else {
		highlights = [
			{
				label: 'Longest hold',
				value: formatDuration(bests.all.maxDurationSeconds),
				sublabel: 'Single unbroken effort'
			},
			{
				label: 'Best session',
				value: formatDuration(maxSessionDurationSeconds),
				sublabel: 'Total time in one workout'
			},
			bests.all.maxWeightG > 0
				? {
						label: 'Heaviest load',
						value: kgText(bests.all.maxWeightG),
						sublabel: 'Weighted hold'
					}
				: {
						label: 'Lifetime time',
						value: formatDuration(lifetimeDurationSeconds),
						sublabel: 'Total working time'
					},
			{
				label: 'Logged',
				value: `${totalWorkingSets} ${totalWorkingSets === 1 ? 'set' : 'sets'}`,
				sublabel: pluralSessions(sessionCount)
			}
		];
	}

	const detailForSession = (session: EnrichedProgressSession) =>
		`${session.workingSetCount} ${session.workingSetCount === 1 ? 'set' : 'sets'} · ${session.totalReps} reps`;

	let charts: ExerciseChartMetric[];
	if (mode === 'loaded') {
		const e1rmPoints = withRollingTrend(
			enrichedChronological
				.filter((s) => s.best1rmG > 0)
				.map((s) => ({
					label: formatChartDate(s.startedAt),
					value: s.best1rmG / 1000
				}))
		);
		const topWeightPoints = withRollingTrend(
			enrichedChronological
				.filter((s) => s.topWeightG > 0)
				.map((s) => ({
					label: formatChartDate(s.startedAt),
					value: s.topWeightG / 1000
				}))
		);
		const volumePoints = enrichedChronological.map((s) => ({
			label: formatChartDate(s.startedAt),
			value: Math.round(s.volumeG / 1000),
			detail: detailForSession(s)
		}));
		const repsPoints = enrichedChronological.map((s) => ({
			label: formatChartDate(s.startedAt),
			value: s.totalReps,
			detail: `${s.workingSetCount} ${s.workingSetCount === 1 ? 'set' : 'sets'}`
		}));
		charts = [
			{
				id: 'e1rm',
				label: 'Est. 1RM',
				description: 'Best estimated one-rep max in each session',
				kind: 'line',
				unit: 'kg',
				decimals: 1,
				points: e1rmPoints
			},
			{
				id: 'top_weight',
				label: 'Top weight',
				description: 'Heaviest working weight lifted in each session',
				kind: 'line',
				unit: 'kg',
				decimals: 1,
				points: topWeightPoints
			},
			{
				id: 'volume',
				label: 'Volume',
				description: 'Total working weight × reps per session',
				kind: 'bar',
				unit: 'kg',
				decimals: 0,
				points: volumePoints
			},
			{
				id: 'reps',
				label: 'Reps',
				description: 'Total working reps completed per session',
				kind: 'bar',
				unit: 'reps',
				decimals: 0,
				points: repsPoints
			}
		];
	} else if (mode === 'unloaded') {
		charts = [
			{
				id: 'best_reps',
				label: 'Best set',
				description: 'Most unbroken reps in a single set',
				kind: 'line',
				unit: 'reps',
				decimals: 0,
				points: withRollingTrend(
					enrichedChronological
						.filter((s) => s.maxUnbrokenReps > 0)
						.map((s) => ({
							label: formatChartDate(s.startedAt),
							value: s.maxUnbrokenReps
						}))
				)
			},
			{
				id: 'reps',
				label: 'Total reps',
				description: 'Total working reps completed per session',
				kind: 'bar',
				unit: 'reps',
				decimals: 0,
				points: enrichedChronological.map((s) => ({
					label: formatChartDate(s.startedAt),
					value: s.totalReps,
					detail: `${s.workingSetCount} ${s.workingSetCount === 1 ? 'set' : 'sets'}`
				}))
			}
		];
	} else if (mode === 'assisted') {
		charts = [
			{
				id: 'assistance',
				label: 'Assistance',
				description: 'Least assistance used per session: lower means stronger',
				kind: 'line',
				unit: 'kg',
				decimals: 1,
				points: withRollingTrend(
					enrichedChronological
						.filter((s) => s.leastAssistanceG !== null)
						.map((s) => ({
							label: formatChartDate(s.startedAt),
							value: (s.leastAssistanceG ?? 0) / 1000
						}))
				)
			},
			{
				id: 'reps',
				label: 'Total reps',
				description: 'Total working reps completed per session',
				kind: 'bar',
				unit: 'reps',
				decimals: 0,
				points: enrichedChronological.map((s) => ({
					label: formatChartDate(s.startedAt),
					value: s.totalReps,
					detail: `${s.workingSetCount} ${s.workingSetCount === 1 ? 'set' : 'sets'}`
				}))
			}
		];
	} else {
		charts = [
			{
				id: 'longest_hold',
				label: 'Longest hold',
				description: 'Longest unbroken hold in each session',
				kind: 'line',
				unit: 's',
				decimals: 0,
				points: withRollingTrend(
					enrichedChronological
						.filter((s) => s.longestHoldSeconds > 0)
						.map((s) => ({
							label: formatChartDate(s.startedAt),
							value: s.longestHoldSeconds
						}))
				)
			},
			{
				id: 'total_time',
				label: 'Total time',
				description: 'Combined working time held per session',
				kind: 'bar',
				unit: 's',
				decimals: 0,
				points: enrichedChronological.map((s) => ({
					label: formatChartDate(s.startedAt),
					value: s.totalDurationSeconds,
					detail: `${s.workingSetCount} ${s.workingSetCount === 1 ? 'set' : 'sets'}`
				}))
			}
		];
	}

	const lastTrainedAt =
		enrichedChronological.length > 0
			? enrichedChronological[enrichedChronological.length - 1].startedAt
			: null;

	return {
		exercise: input.exercise,
		mode,
		assisted,
		timed,
		unloaded,
		bests,
		totalWorkingSets,
		totalWarmupSets,
		lastTrainedAt,
		highlights,
		sideBalance: buildSideBalance(bests, timed),
		charts,
		sessions: enrichedChronological.slice().reverse()
	};
}
