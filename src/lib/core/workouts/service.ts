import { desc, eq, and, asc, count, gte, inArray, lt, lte } from 'drizzle-orm';
import { db } from '$lib/core/runtime';
import { listBars, listExerciseSummaries, listPlateInventory } from '$lib/core/library/service';
import { getAppSettings } from '$lib/core/settings/service';
import {
	bodyWeightEntries,
	bars,
	goals,
	nutritionEntries,
	nutritionTargets,
	trainingPlanDays,
	trainingPlans,
	workoutSessions,
	plannedExercises,
	plannedSets,
	planScheduleSlots,
	workoutSessionExercises,
	exercises,
	exerciseMuscles,
	muscles,
	workoutSets
} from '$lib/core/db/schema';
import { isAssisted, setLoadColumns } from '$lib/domain/assisted';
import { sevenDayAverage } from '$lib/domain/body';
import { formatDuration } from '$lib/domain/duration';
import { epley1RM } from '$lib/domain/oneRM';
import { longestBout, parseBouts } from '$lib/domain/set-entry';
import {
	SIDE_ORDER,
	setVolumeG,
	sideColumns,
	sidesOf,
	strongerSide,
	type SetSides,
	type SideColumns,
	type SideName
} from '$lib/domain/sides';
import { setMeetsTarget } from '$lib/domain/targets';
import { addToBests, emptyBests, recordsInOrder, type Bests } from '$lib/domain/records';
import { topSet, trainingInsights, type ExerciseHistory, type TopSet } from '$lib/domain/insights';
import {
	nextScheduledDay,
	orderDaysByPosition,
	resolveSequentialDay,
	resolveWeeklyDay
} from '$lib/domain/schedule';
import { sessionName } from '$lib/domain/session-name';
import { setTypeSchema, type SessionKind } from '$lib/schemas/common';
import type {
	logWorkoutSetSchema,
	finishWorkoutSchema,
	setWorkoutExerciseSkippedSchema,
	startHomeWorkoutSchema,
	startWorkoutSchema,
	updateWorkoutSetSchema,
	updateWorkoutSessionSchema
} from '$lib/schemas/training';
import { UserError } from '$lib/core/errors';
import { getLastHomeWorkout, homeExerciseSuggestions } from './home';

/** Replaces the stored bouts column with the parsed list. */
function withBouts<T extends { boutsJson: string | null }>({ boutsJson, ...set }: T) {
	return { ...set, bouts: parseBouts(boutsJson) };
}

/** The per-side columns of a set read back. */
const sideSelection = {
	weightLeftG: workoutSets.weightLeftG,
	weightRightG: workoutSets.weightRightG,
	repsLeft: workoutSets.repsLeft,
	repsRight: workoutSets.repsRight,
	durationLeftSeconds: workoutSets.durationLeftSeconds,
	durationRightSeconds: workoutSets.durationRightSeconds
};

/** Replaces the stored per-side columns with the sides of a one-sided set, or null. */
function withSides<T extends SideColumns>(set: T) {
	const rest: Record<string, unknown> = { ...set };
	for (const column of Object.keys(sideSelection)) delete rest[column];
	return { ...(rest as Omit<T, keyof typeof sideSelection>), sides: sidesOf(set) };
}

/**
 * The amount and weight to store for a set. A one-sided set keeps both sides and stands in
 * with its stronger side; it has no bouts or bar.
 */
function storedAmount(
	input: {
		reps: number | null;
		durationSeconds: number | null;
		bouts: number[] | null;
		displayWeightG: number;
		sides: SetSides | null;
	},
	loadType: string
) {
	const sides = input.sides;
	if (!sides) {
		return {
			reps: input.reps,
			durationSeconds: input.durationSeconds,
			boutsJson: input.bouts ? JSON.stringify(input.bouts) : null,
			...setLoadColumns(loadType, input.displayWeightG),
			...sideColumns(null)
		};
	}
	const stronger = sides[strongerSide(sides, isAssisted(loadType))];
	const timed = input.durationSeconds !== null;
	return {
		reps: timed ? null : Math.max(1, stronger.reps ?? 0),
		durationSeconds: timed ? Math.max(1, stronger.durationSeconds ?? 0) : null,
		boutsJson: null,
		...setLoadColumns(loadType, stronger.weightG),
		...sideColumns({
			left: timed ? { ...sides.left, reps: null } : { ...sides.left, durationSeconds: null },
			right: timed ? { ...sides.right, reps: null } : { ...sides.right, durationSeconds: null }
		})
	};
}

/**
 * An exercise's bests over finished workouts, those that started before `beforeMs` when
 * given, to tell which new sets beat them.
 */
function exerciseBests(exerciseId: string, assisted: boolean, beforeMs?: number): Bests {
	const rows = db
		.select({
			type: workoutSets.type,
			displayWeightG: workoutSets.displayWeightG,
			reps: workoutSets.reps,
			durationSeconds: workoutSets.durationSeconds,
			boutsJson: workoutSets.boutsJson,
			...sideSelection
		})
		.from(workoutSets)
		.innerJoin(
			workoutSessionExercises,
			eq(workoutSets.sessionExerciseId, workoutSessionExercises.id)
		)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.where(
			and(
				eq(workoutSessionExercises.exerciseId, exerciseId),
				eq(workoutSessions.status, 'completed'),
				beforeMs === undefined ? undefined : lt(workoutSessions.startedAt, beforeMs)
			)
		)
		.all();
	const bests = emptyBests();
	for (const row of rows) addToBests(bests, withSides(withBouts(row)), { assisted });
	return bests;
}

/** A rest-paused set ("5+3+2") estimates strength from its biggest unbroken part. */
function unbrokenReps(reps: number, bouts: number[] | null) {
	return bouts?.length ? Math.max(...bouts) : reps;
}

type ChainRow = {
	id: string;
	name: string;
	plannedExerciseId: string | null;
	continuedFromId: string | null;
	sets: unknown[];
	target: { setCount: number } | null;
};

/**
 * Links exercises replaced mid-way: the one switched away from names its replacement
 * (continuedBy) and the replacement's target keeps only the sets that were still left.
 */
function withContinuations<T extends ChainRow>(
	rows: T[]
): (T & { planned: boolean; continuedBy: string | null })[] {
	const byId = new Map(rows.map((row) => [row.id, row]));
	const setsBefore = (row: T) => {
		let total = 0;
		for (let prev = byId.get(row.continuedFromId ?? ''); prev;) {
			total += prev.sets.length;
			prev = byId.get(prev.continuedFromId ?? '');
		}
		return total;
	};
	return rows.map((row) =>
		Object.assign({}, row, {
			planned: row.plannedExerciseId !== null,
			continuedBy: rows.find((other) => other.continuedFromId === row.id)?.name ?? null,
			target: row.target
				? { ...row.target, setCount: Math.max(0, row.target.setCount - setsBefore(row)) }
				: null
		})
	);
}

/** Sets logged on the exercises this one continues, so its sets map to the right planned sets. */
function setsBeforeInChain(continuedFromId: string | null) {
	let total = 0;
	for (let id = continuedFromId; id;) {
		total +=
			db
				.select({ value: count() })
				.from(workoutSets)
				.where(eq(workoutSets.sessionExerciseId, id))
				.get()?.value ?? 0;
		id =
			db
				.select({ continuedFromId: workoutSessionExercises.continuedFromId })
				.from(workoutSessionExercises)
				.where(eq(workoutSessionExercises.id, id))
				.get()?.continuedFromId ?? null;
	}
	return total;
}

/** Timed exercises log a duration per set; everything else logs reps. */
function requireMatchingAmount(
	exercise: { name: string; measure: string },
	set: { reps: number | null; durationSeconds: number | null }
) {
	if (exercise.measure === 'duration' && set.durationSeconds === null) {
		throw new UserError(`${exercise.name} is timed. Log how long the set lasted.`);
	}
	if (exercise.measure !== 'duration' && set.reps === null) {
		throw new UserError(`${exercise.name} is counted in reps. Log the reps for the set.`);
	}
}

export async function getActivePlan() {
	const rows = await db.select().from(trainingPlans).where(eq(trainingPlans.status, 'active'));
	return rows[0] ?? null;
}

export async function getPlanDays(planId: string) {
	return db.select().from(trainingPlanDays).where(eq(trainingPlanDays.planId, planId));
}

/** The latest finished workout, of one kind when given. */
export async function getLastCompletedSession(kind?: SessionKind) {
	const rows = await db
		.select()
		.from(workoutSessions)
		.where(
			and(
				eq(workoutSessions.status, 'completed'),
				kind ? eq(workoutSessions.kind, kind) : undefined
			)
		)
		.orderBy(desc(workoutSessions.endedAt))
		.limit(1);
	return rows[0] ?? null;
}

export async function getWorkoutHistory(limit = 50) {
	const sessions = await db
		.select({
			session: workoutSessions,
			dayName: trainingPlanDays.name,
			dayTitle: trainingPlanDays.title
		})
		.from(workoutSessions)
		.leftJoin(trainingPlanDays, eq(workoutSessions.trainingPlanDayId, trainingPlanDays.id))
		.where(eq(workoutSessions.status, 'completed'))
		.orderBy(desc(workoutSessions.endedAt))
		.limit(limit);
	return Promise.all(
		sessions.map(async ({ session, dayName, dayTitle }) => {
			const sessionExercises = await db
				.select({ id: workoutSessionExercises.id, name: exercises.name })
				.from(workoutSessionExercises)
				.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
				.where(eq(workoutSessionExercises.sessionId, session.id))
				.orderBy(asc(workoutSessionExercises.position));
			const sets = await Promise.all(
				sessionExercises.map((exercise) =>
					db.select().from(workoutSets).where(eq(workoutSets.sessionExerciseId, exercise.id))
				)
			);
			const completedSets = sets.flat();
			// Assistance (an assisted dip machine) is not load moved, so it adds no volume.
			const volumeG = completedSets
				.filter((set) => !isAssisted(set.loadType))
				.reduce((total, set) => total + setVolumeG({ ...set, sides: sidesOf(set) }), 0);
			return {
				id: session.id,
				kind: session.kind,
				endedAt: session.endedAt,
				startedAt: session.startedAt,
				name: sessionName({ kind: session.kind, dayTitle, dayName }),
				exerciseCount: sessionExercises.length,
				// What was actually done, which is what tells home workouts apart.
				exerciseNames: sessionExercises
					.filter((_, index) => sets[index].length > 0)
					.map((exercise) => exercise.name),
				setCount: completedSets.length,
				volumeG
			};
		})
	);
}

export async function getWorkoutSessionDetail(sessionId: string) {
	const result = (
		await db
			.select({
				session: workoutSessions,
				dayName: trainingPlanDays.name,
				dayTitle: trainingPlanDays.title,
				planName: trainingPlans.name
			})
			.from(workoutSessions)
			.leftJoin(trainingPlanDays, eq(workoutSessions.trainingPlanDayId, trainingPlanDays.id))
			.leftJoin(trainingPlans, eq(workoutSessions.trainingPlanId, trainingPlans.id))
			.where(eq(workoutSessions.id, sessionId))
			.limit(1)
	)[0];
	if (!result) return null;
	const exerciseRows = await db
		.select({
			id: workoutSessionExercises.id,
			exerciseId: workoutSessionExercises.exerciseId,
			position: workoutSessionExercises.position,
			name: exercises.name,
			measure: exercises.measure,
			loadType: exercises.loadType,
			plannedExerciseId: workoutSessionExercises.plannedExerciseId,
			continuedFromId: workoutSessionExercises.continuedFromId,
			targetRir: plannedExercises.targetRir,
			substitutedForExerciseId: workoutSessionExercises.substitutedForExerciseId,
			substitutionReason: workoutSessionExercises.substitutionReason,
			isSkipped: workoutSessionExercises.isSkipped,
			skipReason: workoutSessionExercises.skipReason,
			notes: workoutSessionExercises.notes
		})
		.from(workoutSessionExercises)
		.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
		.leftJoin(plannedExercises, eq(workoutSessionExercises.plannedExerciseId, plannedExercises.id))
		.where(eq(workoutSessionExercises.sessionId, sessionId))
		.orderBy(asc(workoutSessionExercises.position));
	// What the plan prescribed, to show each exercise and set against it.
	const plannedIds = [
		...new Set(
			exerciseRows.flatMap((row) => (row.plannedExerciseId ? [row.plannedExerciseId] : []))
		)
	];
	const prescribed = plannedIds.length
		? await db
				.select({
					id: plannedSets.id,
					plannedExerciseId: plannedSets.plannedExerciseId,
					minReps: plannedSets.minReps,
					maxReps: plannedSets.maxReps,
					durationSeconds: plannedSets.targetDurationSeconds
				})
				.from(plannedSets)
				.where(inArray(plannedSets.plannedExerciseId, plannedIds))
				.orderBy(asc(plannedSets.position))
		: [];
	const startedAt = result.session.startedAt;
	const sessionExercises = await Promise.all(
		exerciseRows.map(async (exercise) => {
			const originalExercise = exercise.substitutedForExerciseId
				? (
						await db
							.select({ name: exercises.name })
							.from(exercises)
							.where(eq(exercises.id, exercise.substitutedForExerciseId))
							.limit(1)
					)[0]
				: null;
			const planned = prescribed.filter(
				(set) => set.plannedExerciseId === exercise.plannedExerciseId
			);
			return {
				...exercise,
				originalName: originalExercise?.name ?? null,
				target: planned.length
					? {
							setCount: planned.length,
							minReps: planned[0].minReps,
							maxReps: planned[0].maxReps,
							durationSeconds: planned[0].durationSeconds,
							targetRir: exercise.targetRir
						}
					: null,
				sets: await db
					.select({
						id: workoutSets.id,
						plannedSetId: workoutSets.plannedSetId,
						position: workoutSets.position,
						type: workoutSets.type,
						loadType: workoutSets.loadType,
						reps: workoutSets.reps,
						durationSeconds: workoutSets.durationSeconds,
						boutsJson: workoutSets.boutsJson,
						displayWeightG: workoutSets.displayWeightG,
						rir: workoutSets.rir,
						rpeX10: workoutSets.rpeX10,
						notes: workoutSets.notes,
						barId: workoutSets.barId,
						plateConfigurationJson: workoutSets.plateConfigurationJson,
						...sideSelection
					})
					.from(workoutSets)
					.where(eq(workoutSets.sessionExerciseId, exercise.id))
					.orderBy(asc(workoutSets.position))
					.then((sets) => {
						const assisted = isAssisted(exercise.loadType);
						const read = sets.map(({ plannedSetId, ...set }) => {
							const withSplit = withSides(withBouts(set));
							const target = prescribed.find((item) => item.id === plannedSetId) ?? null;
							return { ...withSplit, targetMet: setMeetsTarget(withSplit, target) };
						});
						// The bests each set beat, against workouts before this one.
						const records = recordsInOrder(
							exerciseBests(exercise.exerciseId, assisted, startedAt),
							read,
							{ assisted }
						);
						return read.map((set, index) => ({ ...set, records: records[index] }));
					})
			};
		})
	);
	const allSets = sessionExercises.flatMap((exercise) => exercise.sets);
	// Assistance (an assisted dip machine) is not load moved, so it adds no volume.
	const loadedSets = sessionExercises.flatMap((exercise) =>
		exercise.sets.filter((set) => !isAssisted(set.loadType ?? exercise.loadType))
	);
	return {
		...result.session,
		name: sessionName({
			kind: result.session.kind,
			dayTitle: result.dayTitle,
			dayName: result.dayName
		}),
		planName: result.planName,
		exercises: withContinuations(sessionExercises),
		setCount: allSets.length,
		volumeG: loadedSets.reduce((total, set) => total + setVolumeG(set), 0)
	};
}

export async function getPersonalRecords() {
	const sets = await db
		.select({
			exerciseId: workoutSessionExercises.exerciseId,
			name: exercises.name,
			measure: exercises.measure,
			loadType: exercises.loadType,
			weightG: workoutSets.displayWeightG,
			reps: workoutSets.reps,
			durationSeconds: workoutSets.durationSeconds,
			boutsJson: workoutSets.boutsJson,
			completedAt: workoutSets.completedAt,
			...sideSelection
		})
		.from(workoutSets)
		.innerJoin(
			workoutSessionExercises,
			eq(workoutSets.sessionExerciseId, workoutSessionExercises.id)
		)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
		.where(eq(workoutSessions.status, 'completed'));
	const records = new Map<
		string,
		{
			exerciseId: string;
			name: string;
			measure: string;
			/** The weight logged is assistance: the record is the least of it. */
			assisted: boolean;
			maxWeightG: number;
			maxReps: number;
			maxDurationSeconds: number;
			estimated1rmG: number;
			/** Assisted exercises: the least assistance used, and the most reps done with it. */
			leastAssistanceG: number | null;
			repsAtLeastAssistance: number;
			achievedAt: number | null;
			/** Exercises done one side at a time: each side's best estimated one-rep max. */
			sides: { left: number; right: number } | null;
		}
	>();
	// A one-sided set counts as one effort per side.
	const efforts = sets.flatMap((row) => {
		const sides = sidesOf(row);
		if (!sides) return [{ ...row, side: null as SideName | null }];
		return (['left', 'right'] as const).map((side) => ({
			...row,
			side,
			weightG: sides[side].weightG,
			reps: sides[side].reps,
			durationSeconds: sides[side].durationSeconds,
			boutsJson: null
		}));
	});
	for (const set of efforts) {
		const weightG = set.weightG ?? 0;
		const bouts = parseBouts(set.boutsJson);
		const reps = set.reps ?? 0;
		// Timed sets have no one-rep max; their record is the longest unbroken hold.
		const durationSeconds = longestBout({ durationSeconds: set.durationSeconds, bouts });
		const assisted = isAssisted(set.loadType);
		// Assistance is not a load to estimate a one-rep max from.
		const estimate =
			set.reps === null || assisted ? 0 : (epley1RM(weightG, unbrokenReps(reps, bouts)) ?? weightG);
		const current = records.get(set.exerciseId);
		if (!current) {
			records.set(set.exerciseId, {
				exerciseId: set.exerciseId,
				name: set.name,
				measure: set.measure,
				assisted,
				maxWeightG: weightG,
				maxReps: reps,
				maxDurationSeconds: durationSeconds,
				estimated1rmG: estimate,
				leastAssistanceG: assisted && set.reps !== null ? weightG : null,
				repsAtLeastAssistance: assisted ? reps : 0,
				achievedAt: set.completedAt,
				sides: set.side ? { left: 0, right: 0, [set.side]: estimate } : null
			});
			continue;
		}
		if (set.side) {
			current.sides ??= { left: 0, right: 0 };
			current.sides[set.side] = Math.max(current.sides[set.side], estimate);
		}
		if (assisted && set.reps !== null) {
			const least = current.leastAssistanceG;
			if (
				least === null ||
				weightG < least ||
				(weightG === least && reps > current.repsAtLeastAssistance)
			) {
				current.leastAssistanceG = weightG;
				current.repsAtLeastAssistance = reps;
				current.achievedAt = set.completedAt;
			}
		}
		current.maxWeightG = Math.max(current.maxWeightG, weightG);
		current.maxReps = Math.max(current.maxReps, reps);
		if (durationSeconds > current.maxDurationSeconds) {
			current.maxDurationSeconds = durationSeconds;
			if (current.measure === 'duration') current.achievedAt = set.completedAt;
		}
		if (estimate > current.estimated1rmG) {
			current.estimated1rmG = estimate;
			current.achievedAt = set.completedAt;
		}
	}
	return [...records.values()].sort(
		(a, b) => b.estimated1rmG - a.estimated1rmG || b.maxDurationSeconds - a.maxDurationSeconds
	);
}

export interface PracticedExerciseSummary {
	exerciseId: string;
	name: string;
	loadType: string;
	measure: string;
	equipmentCategory: string | null;
	primaryMuscles: string[];
	assisted: boolean;
	sessionCount: number;
	workingSetCount: number;
	setCount: number;
	lastTrainedAt: number;
	headline: string;
	subheadline: string;
	sparkline: number[];
}

export async function getPracticedExercises(): Promise<PracticedExerciseSummary[]> {
	const rows = await db
		.select({
			sessionId: workoutSessions.id,
			startedAt: workoutSessions.startedAt,
			exerciseId: exercises.id,
			name: exercises.name,
			loadType: exercises.loadType,
			measure: exercises.measure,
			equipmentCategory: exercises.equipmentCategory,
			type: workoutSets.type,
			reps: workoutSets.reps,
			durationSeconds: workoutSets.durationSeconds,
			boutsJson: workoutSets.boutsJson,
			displayWeightG: workoutSets.displayWeightG,
			...sideSelection
		})
		.from(workoutSets)
		.innerJoin(
			workoutSessionExercises,
			eq(workoutSets.sessionExerciseId, workoutSessionExercises.id)
		)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
		.where(eq(workoutSessions.status, 'completed'))
		.orderBy(asc(workoutSessions.startedAt), asc(workoutSets.position));

	if (rows.length === 0) return [];

	const exerciseIds = [...new Set(rows.map((r) => r.exerciseId))];
	const muscleRows = await db
		.select({
			exerciseId: exerciseMuscles.exerciseId,
			muscleName: muscles.name
		})
		.from(exerciseMuscles)
		.innerJoin(muscles, eq(exerciseMuscles.muscleId, muscles.id))
		.where(
			and(inArray(exerciseMuscles.exerciseId, exerciseIds), eq(exerciseMuscles.role, 'primary'))
		);

	const primaryMusclesByExercise = new Map<string, string[]>();
	for (const m of muscleRows) {
		const list = primaryMusclesByExercise.get(m.exerciseId) ?? [];
		list.push(m.muscleName);
		primaryMusclesByExercise.set(m.exerciseId, list);
	}

	type SessionBucket = {
		startedAt: number;
		hasWorking: boolean;
		metricValues: number[];
		workingMetricValues: number[];
	};

	const grouped = new Map<
		string,
		{
			exerciseId: string;
			name: string;
			loadType: string;
			measure: string;
			equipmentCategory: string | null;
			assisted: boolean;
			timed: boolean;
			setCount: number;
			workingSetCount: number;
			lastTrainedAt: number;
			maxWeightG: number;
			maxReps: number;
			maxDurationSeconds: number;
			estimated1rmG: number;
			leastAssistanceG: number | null;
			repsAtLeastAssistance: number;
			sessions: Map<string, SessionBucket>;
		}
	>();

	for (const row of rows) {
		const assisted = isAssisted(row.loadType);
		const timed = row.measure === 'duration';
		const isWarmup = row.type === 'warmup';
		const bouts = parseBouts(row.boutsJson);
		const sides = sidesOf(row);

		const entry = grouped.get(row.exerciseId) ?? {
			exerciseId: row.exerciseId,
			name: row.name,
			loadType: row.loadType,
			measure: row.measure,
			equipmentCategory: row.equipmentCategory,
			assisted,
			timed,
			setCount: 0,
			workingSetCount: 0,
			lastTrainedAt: row.startedAt,
			maxWeightG: 0,
			maxReps: 0,
			maxDurationSeconds: 0,
			estimated1rmG: 0,
			leastAssistanceG: null,
			repsAtLeastAssistance: 0,
			sessions: new Map()
		};

		entry.setCount += 1;
		if (!isWarmup) entry.workingSetCount += 1;
		if (row.startedAt > entry.lastTrainedAt) entry.lastTrainedAt = row.startedAt;

		const efforts = sides
			? SIDE_ORDER.map((side) => ({
					weightG: sides[side].weightG,
					reps: sides[side].reps,
					durationSeconds: sides[side].durationSeconds ?? 0
				}))
			: [
					{
						weightG: row.displayWeightG ?? 0,
						reps: row.reps === null ? null : unbrokenReps(row.reps, bouts),
						durationSeconds: longestBout({ durationSeconds: row.durationSeconds, bouts })
					}
				];

		let sessionMetric = 0;
		for (const effort of efforts) {
			if (!isWarmup) {
				entry.maxWeightG = Math.max(entry.maxWeightG, effort.weightG);
				entry.maxReps = Math.max(entry.maxReps, effort.reps ?? 0);
				entry.maxDurationSeconds = Math.max(entry.maxDurationSeconds, effort.durationSeconds);

				if (assisted && effort.reps !== null) {
					if (
						entry.leastAssistanceG === null ||
						effort.weightG < entry.leastAssistanceG ||
						(effort.weightG === entry.leastAssistanceG && effort.reps > entry.repsAtLeastAssistance)
					) {
						entry.leastAssistanceG = effort.weightG;
						entry.repsAtLeastAssistance = effort.reps;
					}
				} else if (!timed && effort.reps !== null && effort.weightG > 0) {
					const est = epley1RM(effort.weightG, effort.reps) ?? 0;
					entry.estimated1rmG = Math.max(entry.estimated1rmG, est);
				}
			}

			if (timed) {
				sessionMetric = Math.max(sessionMetric, effort.durationSeconds);
			} else if (assisted) {
				sessionMetric = effort.weightG / 1000;
			} else if (effort.weightG > 0 && effort.reps !== null) {
				sessionMetric = Math.max(
					sessionMetric,
					(epley1RM(effort.weightG, effort.reps) ?? effort.weightG) / 1000
				);
			} else {
				sessionMetric = Math.max(sessionMetric, effort.reps ?? 0);
			}
		}

		const bucket = entry.sessions.get(row.sessionId) ?? {
			startedAt: row.startedAt,
			hasWorking: false,
			metricValues: [],
			workingMetricValues: []
		};
		bucket.metricValues.push(sessionMetric);
		if (!isWarmup) {
			bucket.hasWorking = true;
			bucket.workingMetricValues.push(sessionMetric);
		}
		entry.sessions.set(row.sessionId, bucket);
		grouped.set(row.exerciseId, entry);
	}

	return [...grouped.values()]
		.map((entry) => {
			let headline: string;
			let subheadline: string;
			if (entry.timed) {
				headline = `${formatDuration(entry.maxDurationSeconds)} longest`;
				subheadline =
					entry.maxWeightG > 0 ? `Top ${(entry.maxWeightG / 1000).toFixed(1)} kg` : 'Timed';
			} else if (entry.assisted && entry.leastAssistanceG !== null) {
				headline =
					entry.leastAssistanceG === 0
						? `Unassisted × ${entry.repsAtLeastAssistance}`
						: `−${(entry.leastAssistanceG / 1000).toFixed(1)} kg × ${entry.repsAtLeastAssistance}`;
				subheadline = 'Least assist';
			} else if (entry.maxWeightG === 0) {
				headline = `${entry.maxReps} reps best`;
				subheadline = 'Bodyweight';
			} else if (entry.estimated1rmG > 0) {
				headline = `${(entry.estimated1rmG / 1000).toFixed(1)} kg e1RM`;
				subheadline = `Top ${(entry.maxWeightG / 1000).toFixed(1)} kg`;
			} else {
				headline = `${(entry.maxWeightG / 1000).toFixed(1)} kg top`;
				subheadline = `${entry.maxReps} reps best`;
			}

			const orderedBuckets = [...entry.sessions.values()].sort((a, b) => a.startedAt - b.startedAt);
			const sparkline = orderedBuckets.slice(-8).map((bucket) => {
				const values = bucket.hasWorking ? bucket.workingMetricValues : bucket.metricValues;
				if (values.length === 0) return 0;
				return entry.assisted ? Math.min(...values) : Math.max(...values);
			});

			return {
				exerciseId: entry.exerciseId,
				name: entry.name,
				loadType: entry.loadType,
				measure: entry.measure,
				equipmentCategory: entry.equipmentCategory,
				primaryMuscles: primaryMusclesByExercise.get(entry.exerciseId) ?? [],
				assisted: entry.assisted,
				sessionCount: entry.sessions.size,
				workingSetCount: entry.workingSetCount,
				setCount: entry.setCount,
				lastTrainedAt: entry.lastTrainedAt,
				headline,
				subheadline,
				sparkline
			};
		})
		.sort((a, b) => b.lastTrainedAt - a.lastTrainedAt);
}

export async function getExerciseProgress(exerciseId: string) {
	const exerciseRow = (
		await db
			.select({
				id: exercises.id,
				name: exercises.name,
				loadType: exercises.loadType,
				measure: exercises.measure,
				unilateral: exercises.unilateral,
				category: exercises.category,
				equipmentCategory: exercises.equipmentCategory
			})
			.from(exercises)
			.where(eq(exercises.id, exerciseId))
			.limit(1)
	)[0];
	if (!exerciseRow) return null;
	const primaryMuscleRows = await db
		.select({ name: muscles.name })
		.from(exerciseMuscles)
		.innerJoin(muscles, eq(exerciseMuscles.muscleId, muscles.id))
		.where(and(eq(exerciseMuscles.exerciseId, exerciseId), eq(exerciseMuscles.role, 'primary')));
	const exercise = {
		id: exerciseRow.id,
		name: exerciseRow.name,
		loadType: exerciseRow.loadType,
		measure: exerciseRow.measure,
		unilateral: exerciseRow.unilateral === 1,
		category: exerciseRow.category,
		equipmentCategory: exerciseRow.equipmentCategory,
		primaryMuscles: primaryMuscleRows.map((m) => m.name)
	};
	const rows = await db
		.select({
			sessionId: workoutSessions.id,
			kind: workoutSessions.kind,
			startedAt: workoutSessions.startedAt,
			endedAt: workoutSessions.endedAt,
			dayName: trainingPlanDays.name,
			dayTitle: trainingPlanDays.title,
			setId: workoutSets.id,
			position: workoutSets.position,
			type: workoutSets.type,
			loadType: workoutSets.loadType,
			reps: workoutSets.reps,
			durationSeconds: workoutSets.durationSeconds,
			boutsJson: workoutSets.boutsJson,
			displayWeightG: workoutSets.displayWeightG,
			rir: workoutSets.rir,
			rpeX10: workoutSets.rpeX10,
			notes: workoutSets.notes,
			barId: workoutSets.barId,
			plateConfigurationJson: workoutSets.plateConfigurationJson,
			...sideSelection
		})
		.from(workoutSessionExercises)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.innerJoin(workoutSets, eq(workoutSets.sessionExerciseId, workoutSessionExercises.id))
		.leftJoin(trainingPlanDays, eq(workoutSessions.trainingPlanDayId, trainingPlanDays.id))
		.where(
			and(
				eq(workoutSessionExercises.exerciseId, exerciseId),
				eq(workoutSessions.status, 'completed')
			)
		)
		.orderBy(desc(workoutSessions.startedAt), asc(workoutSets.position));
	const sessions = new Map<
		string,
		{
			id: string;
			kind: string;
			startedAt: number;
			endedAt: number | null;
			name: string;
			sets: Array<{
				id: string;
				position: number;
				type: string;
				loadType: string;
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
			}>;
		}
	>();
	for (const row of rows) {
		const session = sessions.get(row.sessionId) ?? {
			id: row.sessionId,
			kind: row.kind,
			startedAt: row.startedAt,
			endedAt: row.endedAt,
			name: sessionName(row),
			sets: []
		};
		const bouts = parseBouts(row.boutsJson);
		const sides = sidesOf(row);
		const setAssisted = isAssisted(row.loadType ?? exercise.loadType);
		const estimated1rmG = setAssisted
			? null
			: sides
				? Math.max(
						0,
						...SIDE_ORDER.map((side) => {
							const amount = sides[side];
							if (amount.reps === null || amount.weightG <= 0) return 0;
							return epley1RM(amount.weightG, amount.reps) ?? 0;
						})
					) || null
				: row.reps === null || row.displayWeightG === null
					? null
					: epley1RM(row.displayWeightG, unbrokenReps(row.reps, bouts));
		session.sets.push({
			id: row.setId,
			position: row.position,
			type: row.type,
			loadType: row.loadType,
			reps: row.reps,
			durationSeconds: row.durationSeconds,
			bouts,
			displayWeightG: row.displayWeightG,
			rir: row.rir,
			rpeX10: row.rpeX10,
			notes: row.notes,
			plateConfigurationJson: row.plateConfigurationJson,
			sides,
			estimated1rmG
		});
		sessions.set(row.sessionId, session);
	}
	return { exercise, sessions: [...sessions.values()] };
}

const INSIGHT_WINDOW_MS = 120 * 86_400_000;

/** Plain observations from the last few months of training and weigh-ins. */
export async function getTrainingInsights(now = Date.now()) {
	const since = now - INSIGHT_WINDOW_MS;
	const rows = await db
		.select({
			sessionId: workoutSessions.id,
			startedAt: workoutSessions.startedAt,
			exerciseId: exercises.id,
			name: exercises.name,
			loadType: exercises.loadType,
			measure: exercises.measure,
			type: workoutSets.type,
			weightG: workoutSets.displayWeightG,
			reps: workoutSets.reps,
			durationSeconds: workoutSets.durationSeconds
		})
		.from(workoutSets)
		.innerJoin(
			workoutSessionExercises,
			eq(workoutSets.sessionExerciseId, workoutSessionExercises.id)
		)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
		.where(and(eq(workoutSessions.status, 'completed'), gte(workoutSessions.startedAt, since)))
		.orderBy(asc(workoutSessions.startedAt));
	// Each exercise's sets, grouped by workout in the order they were done.
	const histories = new Map<
		string,
		Omit<ExerciseHistory, 'sessions'> & {
			bySession: Map<string, { startedAt: number; sets: TopSet[] }>;
		}
	>();
	for (const row of rows) {
		if (row.type === 'warmup') continue;
		const history = histories.get(row.exerciseId) ?? {
			exerciseId: row.exerciseId,
			name: row.name,
			assisted: isAssisted(row.loadType),
			timed: row.measure === 'duration',
			bySession: new Map()
		};
		const session = history.bySession.get(row.sessionId) ?? { startedAt: row.startedAt, sets: [] };
		session.sets.push({
			weightG: row.weightG ?? 0,
			reps: row.reps,
			durationSeconds: row.durationSeconds
		});
		history.bySession.set(row.sessionId, session);
		histories.set(row.exerciseId, history);
	}
	const exerciseHistories: ExerciseHistory[] = [...histories.values()].map(
		({ bySession, ...history }) => ({
			...history,
			sessions: [...bySession.values()].map((session) => ({
				startedAt: session.startedAt,
				top: topSet(session.sets, history)!
			}))
		})
	);
	const workouts = await db
		.select({ startedAt: workoutSessions.startedAt, endedAt: workoutSessions.endedAt })
		.from(workoutSessions)
		.where(and(eq(workoutSessions.status, 'completed'), gte(workoutSessions.startedAt, since)));
	const bodyWeights = await db
		.select({ measuredAt: bodyWeightEntries.measuredAt, weightG: bodyWeightEntries.weightG })
		.from(bodyWeightEntries)
		.where(gte(bodyWeightEntries.measuredAt, now - 14 * 86_400_000));
	return trainingInsights({
		exercises: exerciseHistories,
		workouts: workouts.flatMap((workout) =>
			workout.endedAt
				? [
						{
							startedAt: workout.startedAt,
							minutes: (workout.endedAt - workout.startedAt) / 60_000
						}
					]
				: []
		),
		bodyWeights,
		now
	});
}

export async function getMuscleSetStats() {
	const now = Date.now();
	const rows = await db
		.select({
			muscleId: muscles.id,
			muscleName: muscles.name,
			contribution: exerciseMuscles.contribution,
			setType: workoutSets.type,
			completedAt: workoutSets.completedAt
		})
		.from(workoutSets)
		.innerJoin(
			workoutSessionExercises,
			eq(workoutSets.sessionExerciseId, workoutSessionExercises.id)
		)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.innerJoin(exerciseMuscles, eq(workoutSessionExercises.exerciseId, exerciseMuscles.exerciseId))
		.innerJoin(muscles, eq(exerciseMuscles.muscleId, muscles.id))
		.where(eq(workoutSessions.status, 'completed'));
	const countedSetTypes = new Set(['working', 'backoff', 'drop', 'failure', 'amrap']);
	const stats = new Map<string, { id: string; name: string; sets7: number; sets30: number }>();
	for (const row of rows) {
		if (!countedSetTypes.has(row.setType) || row.completedAt === null) continue;
		const stat = stats.get(row.muscleId) ?? {
			id: row.muscleId,
			name: row.muscleName,
			sets7: 0,
			sets30: 0
		};
		const age = now - row.completedAt;
		if (age <= 30 * 86_400_000) stat.sets30 += row.contribution;
		if (age <= 7 * 86_400_000) stat.sets7 += row.contribution;
		stats.set(row.muscleId, stat);
	}
	return [...stats.values()].sort((a, b) => b.sets7 - a.sets7 || b.sets30 - a.sets30);
}

export async function getActiveWorkout() {
	const rows = await db
		.select()
		.from(workoutSessions)
		.where(eq(workoutSessions.status, 'active'))
		.orderBy(desc(workoutSessions.startedAt))
		.limit(1);
	return rows[0] ?? null;
}

function getSessionById(id: string) {
	return db.select().from(workoutSessions).where(eq(workoutSessions.id, id)).get() ?? null;
}

async function resolveTargetSession(sessionId: string | undefined, missingMessage: string) {
	const session = sessionId ? getSessionById(sessionId) : await getActiveWorkout();
	if (!session) throw new UserError(missingMessage);
	return session;
}

function newSession(
	origin: {
		kind: SessionKind;
		trainingPlanId: string | null;
		trainingPlanDayId: string | null;
	},
	options?: { id?: string; startedAt?: number }
) {
	const timestamp = options?.startedAt ?? Date.now();
	return {
		id: options?.id ?? crypto.randomUUID(),
		...origin,
		scheduledDate: timestamp,
		arrivedAt: timestamp,
		startedAt: timestamp,
		endedAt: null,
		leftAt: null,
		bodyWeightG: null,
		energyBefore: null,
		energyAfter: null,
		difficulty: null,
		sleepHours: null,
		soreness: null,
		motivation: null,
		painLevel: null,
		notes: null,
		status: 'active',
		createdAt: timestamp,
		updatedAt: timestamp
	};
}

/** Starts the next scheduled day, or a specific day of the active plan when one is chosen. */
export async function startWorkout(input?: string | typeof startWorkoutSchema._output) {
	const opts = typeof input === 'string' ? { planDayId: input } : (input ?? {});
	if (opts.id) {
		const byId = getSessionById(opts.id);
		if (byId) return byId;
	}
	const existing = await getActiveWorkout();
	if (existing?.kind === 'home') {
		throw new UserError('Finish or cancel your home workout before starting a gym workout.');
	}
	if (existing) {
		if (opts.id) {
			throw new UserError('Another workout is already in progress. Finish or cancel it first.');
		}
		return existing;
	}

	const resolution = await resolveToday();
	if (!resolution.plan) throw new UserError('Create an active plan before starting a workout.');
	if (!opts.planDayId && resolution.restDay) {
		throw new UserError(
			'Today is a rest day in your schedule. Choose a day on Train to train anyway.'
		);
	}
	const chosenDay = opts.planDayId
		? (await getPlanDays(resolution.plan.id)).find((day) => day.id === opts.planDayId)
		: resolution.nextDay;
	if (!chosenDay) throw new UserError('That day is not part of your current plan.');

	const session = newSession(
		{
			kind: 'gym',
			trainingPlanId: resolution.plan.id,
			trainingPlanDayId: chosenDay.id
		},
		{ id: opts.id, startedAt: opts.startedAt }
	);
	const planExercises = await db
		.select()
		.from(plannedExercises)
		.where(eq(plannedExercises.planDayId, chosenDay.id))
		.orderBy(asc(plannedExercises.position));

	db.transaction((tx) => {
		tx.insert(workoutSessions).values(session).run();
		if (planExercises.length) {
			tx.insert(workoutSessionExercises)
				.values(
					planExercises.map((exercise) => ({
						id: opts.exerciseIds?.[exercise.id] ?? crypto.randomUUID(),
						sessionId: session.id,
						plannedExerciseId: exercise.id,
						exerciseId: exercise.exerciseId,
						exerciseVariantId: exercise.exerciseVariantId,
						position: exercise.position,
						startedAt: null,
						endedAt: null,
						substitutedForExerciseId: null,
						substitutionReason: null,
						painLevel: null,
						notes: exercise.notes,
						isSkipped: 0,
						skipReason: null
					}))
				)
				.run();
		}
	});

	return session;
}

/**
 * Starts a home workout for an off-gym day. It needs no plan and does not count as a plan
 * day: exercises are added as they are done, and the gym rotation carries on unchanged.
 */
export async function startHomeWorkout(input?: typeof startHomeWorkoutSchema._output) {
	if (input?.id) {
		const byId = getSessionById(input.id);
		if (byId) return byId;
	}
	const existing = await getActiveWorkout();
	if (existing) {
		if (!input?.id && existing.kind === 'home') return existing;
		throw new UserError(
			existing.kind === 'home'
				? 'Another workout is already in progress. Finish or cancel it first.'
				: 'Finish or cancel your gym workout before starting a home workout.'
		);
	}
	const session = newSession(
		{ kind: 'home', trainingPlanId: null, trainingPlanDayId: null },
		{ id: input?.id, startedAt: input?.startedAt }
	);
	db.insert(workoutSessions).values(session).run();
	return session;
}

export async function getActiveWorkoutDetail() {
	const session = await getActiveWorkout();
	if (!session) return null;
	const [plan, day] = await Promise.all([
		session.trainingPlanId
			? db
					.select({ name: trainingPlans.name })
					.from(trainingPlans)
					.where(eq(trainingPlans.id, session.trainingPlanId))
					.limit(1)
			: Promise.resolve([]),
		session.trainingPlanDayId
			? db
					.select({ name: trainingPlanDays.name, title: trainingPlanDays.title })
					.from(trainingPlanDays)
					.where(eq(trainingPlanDays.id, session.trainingPlanDayId))
					.limit(1)
			: Promise.resolve([])
	]);
	const rows = await db
		.select({
			id: workoutSessionExercises.id,
			exerciseId: workoutSessionExercises.exerciseId,
			position: workoutSessionExercises.position,
			name: exercises.name,
			loadType: exercises.loadType,
			measure: exercises.measure,
			unilateral: exercises.unilateral,
			plannedUnilateral: plannedExercises.isUnilateral,
			restSeconds: plannedExercises.restSeconds,
			supersetGroup: plannedExercises.supersetGroup,
			defaultRestSeconds: exercises.defaultRestSeconds,
			plannedExerciseId: workoutSessionExercises.plannedExerciseId,
			continuedFromId: workoutSessionExercises.continuedFromId,
			targetRir: plannedExercises.targetRir,
			coachCue: plannedExercises.notes,
			substitutedForExerciseId: workoutSessionExercises.substitutedForExerciseId,
			substitutionReason: workoutSessionExercises.substitutionReason,
			isSkipped: workoutSessionExercises.isSkipped,
			skipReason: workoutSessionExercises.skipReason
		})
		.from(workoutSessionExercises)
		.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
		.leftJoin(plannedExercises, eq(workoutSessionExercises.plannedExerciseId, plannedExercises.id))
		.where(eq(workoutSessionExercises.sessionId, session.id))
		.orderBy(asc(workoutSessionExercises.position));
	const substitutionOptions = listExerciseSummaries();
	const loaded = await Promise.all(
		rows.map(async ({ defaultRestSeconds, plannedUnilateral, ...exercise }) => {
			const originalExercise = exercise.substitutedForExerciseId
				? (
						await db
							.select({ name: exercises.name })
							.from(exercises)
							.where(eq(exercises.id, exercise.substitutedForExerciseId))
							.limit(1)
					)[0]
				: null;
			const setSelection = {
				id: workoutSets.id,
				position: workoutSets.position,
				type: workoutSets.type,
				loadType: workoutSets.loadType,
				reps: workoutSets.reps,
				durationSeconds: workoutSets.durationSeconds,
				boutsJson: workoutSets.boutsJson,
				displayWeightG: workoutSets.displayWeightG,
				rir: workoutSets.rir,
				rpeX10: workoutSets.rpeX10,
				notes: workoutSets.notes,
				barId: workoutSets.barId,
				plateConfigurationJson: workoutSets.plateConfigurationJson,
				...sideSelection
			};
			const recentSessions = readRecentExerciseSessions(exercise.exerciseId, 3);
			const plannedTargets = exercise.plannedExerciseId
				? await db
						.select({
							minReps: plannedSets.minReps,
							maxReps: plannedSets.maxReps,
							durationSeconds: plannedSets.targetDurationSeconds
						})
						.from(plannedSets)
						.where(eq(plannedSets.plannedExerciseId, exercise.plannedExerciseId))
						.orderBy(asc(plannedSets.position))
				: [];
			return {
				...exercise,
				// Exercises added on the day have no plan entry; use the exercise's own rest.
				restSeconds: exercise.restSeconds ?? defaultRestSeconds,
				// Each side logged on its own, set on the exercise or for this plan entry.
				unilateral: exercise.unilateral === 1 || plannedUnilateral === 1,
				// What earlier workouts reached, to tell a new best the moment it is logged.
				bests: exerciseBests(exercise.exerciseId, isAssisted(exercise.loadType)),
				target: plannedTargets.length
					? {
							setCount: plannedTargets.length,
							minReps: plannedTargets[0].minReps,
							maxReps: plannedTargets[0].maxReps,
							durationSeconds: plannedTargets[0].durationSeconds,
							targetRir: exercise.targetRir,
							cue: exercise.coachCue
						}
					: null,
				originalName: originalExercise?.name ?? null,
				sets: await db
					.select({
						...setSelection
					})
					.from(workoutSets)
					.where(eq(workoutSets.sessionExerciseId, exercise.id))
					.orderBy(asc(workoutSets.position))
					.then((sets) => sets.map((set) => withSides(withBouts(set)))),
				previousSets: recentSessions[0]?.sets ?? [],
				recentSessions
			};
		})
	);
	return {
		...session,
		planName: plan[0]?.name ?? null,
		dayName: day[0]?.title ?? day[0]?.name ?? null,
		substitutionOptions,
		// One-tap adds for a home workout, which starts without any exercises.
		homeSuggestionIds: session.kind === 'home' ? homeExerciseSuggestions(session.id) : [],
		exercises: withContinuations(loaded)
	};
}

export async function logWorkoutSet(input: typeof logWorkoutSetSchema._output) {
	const existing = (
		await db.select().from(workoutSets).where(eq(workoutSets.id, input.id)).limit(1)
	)[0];
	if (existing) return existing;
	const session = await resolveTargetSession(
		input.sessionId,
		'Start a workout before logging sets.'
	);
	const row = (
		await db
			.select({
				id: workoutSessionExercises.id,
				exerciseId: workoutSessionExercises.exerciseId,
				name: exercises.name,
				loadType: exercises.loadType,
				measure: exercises.measure,
				plannedExerciseId: workoutSessionExercises.plannedExerciseId,
				continuedFromId: workoutSessionExercises.continuedFromId,
				startedAt: workoutSessionExercises.startedAt,
				restSeconds: plannedExercises.restSeconds
			})
			.from(workoutSessionExercises)
			.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
			.leftJoin(
				plannedExercises,
				eq(workoutSessionExercises.plannedExerciseId, plannedExercises.id)
			)
			.where(
				and(
					eq(workoutSessionExercises.id, input.sessionExerciseId),
					eq(workoutSessionExercises.sessionId, session.id)
				)
			)
	)[0];
	if (!row) throw new UserError('Exercise not found in this workout.');
	requireMatchingAmount(row, input);
	const bar = input.barId
		? (
				await db
					.select({ id: bars.id, weightG: bars.weightG })
					.from(bars)
					.where(and(eq(bars.id, input.barId), eq(bars.active, 1)))
					.limit(1)
			)[0]
		: null;
	if (input.barId && !bar) throw new UserError('Selected bar is not available.');
	if (bar && !input.sides && input.displayWeightG < bar.weightG) {
		throw new UserError('Total weight cannot be lighter than the selected bar.');
	}
	const current = await db
		.select({ position: workoutSets.position })
		.from(workoutSets)
		.where(eq(workoutSets.sessionExerciseId, row.id))
		.orderBy(desc(workoutSets.position))
		.limit(1);
	const timestamp = input.completedAt ?? Date.now();
	const position = (current[0]?.position ?? -1) + 1;
	const plannedSet = row.plannedExerciseId
		? (
				await db
					.select({ id: plannedSets.id })
					.from(plannedSets)
					.where(
						and(
							eq(plannedSets.plannedExerciseId, row.plannedExerciseId),
							eq(plannedSets.position, setsBeforeInChain(row.continuedFromId) + position)
						)
					)
					.limit(1)
			)[0]
		: null;
	const effectiveLoadType = input.loadType ?? row.loadType;
	const stored = storedAmount(input, effectiveLoadType);
	const addedWeightG =
		!isAssisted(effectiveLoadType) &&
		effectiveLoadType === 'bodyweight_plus_weight' &&
		(stored.displayWeightG ?? 0) > 0
			? stored.displayWeightG
			: null;
	const set = {
		id: input.id,
		sessionExerciseId: row.id,
		plannedSetId: plannedSet?.id ?? null,
		position,
		type: input.type,
		status: 'completed',
		loadType: effectiveLoadType,
		...stored,
		// Each side of a one-sided set is a single dumbbell or handle, never a loaded bar.
		barId: input.sides ? null : (bar?.id ?? null),
		barWeightGSnapshot: input.sides ? null : (bar?.weightG ?? null),
		bodyWeightGSnapshot: null,
		addedWeightG,
		equipmentId: null,
		equipmentNameSnapshot: null,
		plateConfigurationJson:
			input.platesPerSideG && !input.sides ? JSON.stringify(input.platesPerSideG) : null,
		loadDetailsJson: null,
		rir: input.rir,
		rpeX10: input.rpeX10,
		isFailure: input.type === 'failure' ? 1 : 0,
		partialReps: null,
		targetRestSeconds: row.restSeconds,
		startedAt: timestamp,
		completedAt: timestamp,
		notes: input.notes,
		createdAt: timestamp,
		updatedAt: timestamp
	};
	await db.insert(workoutSets).values(set);
	if (input.loadType && input.loadType !== row.loadType) {
		await db
			.update(exercises)
			.set({ loadType: effectiveLoadType, updatedAt: timestamp })
			.where(eq(exercises.id, row.exerciseId));
	}
	if (row.startedAt === null) {
		await db
			.update(workoutSessionExercises)
			.set({ startedAt: timestamp })
			.where(eq(workoutSessionExercises.id, row.id));
	}
	return set;
}

export async function updateWorkoutSet(input: typeof updateWorkoutSetSchema._output) {
	const session = await resolveTargetSession(
		input.sessionId,
		'Start a workout before changing sets.'
	);
	const existing = (
		await db
			.select({
				id: workoutSets.id,
				exerciseId: exercises.id,
				name: exercises.name,
				measure: exercises.measure,
				loadType: exercises.loadType,
				setLoadType: workoutSets.loadType
			})
			.from(workoutSets)
			.innerJoin(
				workoutSessionExercises,
				eq(workoutSets.sessionExerciseId, workoutSessionExercises.id)
			)
			.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
			.where(and(eq(workoutSets.id, input.id), eq(workoutSessionExercises.sessionId, session.id)))
			.limit(1)
	)[0];
	if (!existing) throw new UserError('Set not found in this workout.');
	requireMatchingAmount(existing, input);
	const bar = input.barId
		? (
				await db
					.select({ id: bars.id, weightG: bars.weightG })
					.from(bars)
					.where(and(eq(bars.id, input.barId), eq(bars.active, 1)))
					.limit(1)
			)[0]
		: null;
	if (input.barId && !bar) throw new UserError('Selected bar is not available.');
	if (bar && !input.sides && input.displayWeightG < bar.weightG) {
		throw new UserError('Total weight cannot be lighter than the selected bar.');
	}
	const updatedAt = Date.now();
	const effectiveLoadType = input.loadType ?? existing.setLoadType ?? existing.loadType;
	const stored = storedAmount(input, effectiveLoadType);
	const addedWeightG =
		!isAssisted(effectiveLoadType) &&
		effectiveLoadType === 'bodyweight_plus_weight' &&
		(stored.displayWeightG ?? 0) > 0
			? stored.displayWeightG
			: null;
	await db
		.update(workoutSets)
		.set({
			loadType: effectiveLoadType,
			...stored,
			addedWeightG,
			type: input.type,
			rir: input.rir,
			rpeX10: input.rpeX10,
			isFailure: input.type === 'failure' ? 1 : 0,
			notes: input.notes,
			barId: input.sides ? null : (bar?.id ?? null),
			barWeightGSnapshot: input.sides ? null : (bar?.weightG ?? null),
			plateConfigurationJson:
				input.platesPerSideG && !input.sides ? JSON.stringify(input.platesPerSideG) : null,
			updatedAt
		})
		.where(eq(workoutSets.id, input.id));
	if (input.loadType && input.loadType !== existing.loadType) {
		await db
			.update(exercises)
			.set({ loadType: effectiveLoadType, updatedAt })
			.where(eq(exercises.id, existing.exerciseId));
	}
	return { ...input, updatedAt };
}

export async function deleteLatestWorkoutSet(
	id: string,
	options?: { sessionId?: string; allowMissing?: boolean }
) {
	const session = options?.sessionId ? getSessionById(options.sessionId) : await getActiveWorkout();
	if (!session) {
		if (options?.allowMissing) return null;
		throw new UserError('Start a workout before changing sets.');
	}
	const existing = (
		await db
			.select({
				id: workoutSets.id,
				sessionExerciseId: workoutSets.sessionExerciseId,
				position: workoutSets.position,
				type: workoutSets.type,
				reps: workoutSets.reps,
				durationSeconds: workoutSets.durationSeconds,
				boutsJson: workoutSets.boutsJson,
				displayWeightG: workoutSets.displayWeightG,
				rir: workoutSets.rir,
				rpeX10: workoutSets.rpeX10,
				notes: workoutSets.notes,
				barId: workoutSets.barId,
				plateConfigurationJson: workoutSets.plateConfigurationJson,
				...sideSelection
			})
			.from(workoutSets)
			.innerJoin(
				workoutSessionExercises,
				eq(workoutSets.sessionExerciseId, workoutSessionExercises.id)
			)
			.where(and(eq(workoutSets.id, id), eq(workoutSessionExercises.sessionId, session.id)))
			.limit(1)
	)[0];
	if (!existing) {
		if (options?.allowMissing) return null;
		throw new UserError('Set not found in this workout.');
	}
	const latest = (
		await db
			.select({ id: workoutSets.id })
			.from(workoutSets)
			.where(eq(workoutSets.sessionExerciseId, existing.sessionExerciseId))
			.orderBy(desc(workoutSets.position))
			.limit(1)
	)[0];
	if (latest?.id !== id) throw new UserError('Only the latest set for an exercise can be removed.');
	if (
		(existing.reps === null && existing.durationSeconds === null) ||
		existing.displayWeightG === null
	)
		throw new UserError('This set cannot be restored safely.');
	await db.delete(workoutSets).where(eq(workoutSets.id, id));
	return {
		id: existing.id,
		sessionExerciseId: existing.sessionExerciseId,
		reps: existing.reps,
		durationSeconds: existing.durationSeconds,
		bouts: parseBouts(existing.boutsJson),
		sides: sidesOf(existing),
		displayWeightG: existing.displayWeightG,
		type: setTypeSchema.parse(existing.type),
		rir: existing.rir,
		rpeX10: existing.rpeX10,
		notes: existing.notes,
		barId: existing.barId,
		platesPerSideG: existing.plateConfigurationJson
			? (JSON.parse(existing.plateConfigurationJson) as number[])
			: null
	};
}

export async function setWorkoutExerciseSkipped(
	input: typeof setWorkoutExerciseSkippedSchema._output
) {
	const session = await resolveTargetSession(
		input.sessionId,
		'Start a workout before changing exercises.'
	);
	const exercise = (
		await db
			.select({ id: workoutSessionExercises.id })
			.from(workoutSessionExercises)
			.where(
				and(
					eq(workoutSessionExercises.id, input.sessionExerciseId),
					eq(workoutSessionExercises.sessionId, session.id)
				)
			)
			.limit(1)
	)[0];
	if (!exercise) throw new UserError('Exercise not found in this workout.');
	await db
		.update(workoutSessionExercises)
		.set({
			isSkipped: input.skipped ? 1 : 0,
			skipReason: input.skipped ? input.reason : null,
			endedAt: input.skipped ? (input.at ?? Date.now()) : null
		})
		.where(eq(workoutSessionExercises.id, exercise.id));
	return { id: exercise.id, skipped: input.skipped };
}

export async function updateActiveWorkoutSession(input: typeof updateWorkoutSessionSchema._output) {
	const session = await resolveTargetSession(
		input.sessionId,
		'There is no active workout to update.'
	);
	const updatedAt = Date.now();
	const changes = {
		energyBefore: input.energyBefore,
		sleepHours: input.sleepHours,
		soreness: input.soreness,
		motivation: input.motivation,
		notes: input.notes
	};
	await db
		.update(workoutSessions)
		.set({ ...changes, updatedAt })
		.where(eq(workoutSessions.id, session.id));
	return { id: session.id, ...changes, updatedAt };
}

export async function finishActiveWorkout(input: typeof finishWorkoutSchema._output) {
	const session = input.sessionId ? getSessionById(input.sessionId) : await getActiveWorkout();
	if (!session) throw new UserError('There is no active workout to finish.');
	if (input.sessionId && session.status === 'completed') {
		return { id: session.id, endedAt: session.endedAt ?? input.endedAt ?? Date.now() };
	}
	// A home workout is only what was done, so an empty one would just be noise in history.
	if (session.kind === 'home' && loggedSetsInSession(session.id) === 0) {
		throw new UserError('Log at least one set before finishing, or cancel the home workout.');
	}
	const endedAt = input.endedAt ?? Date.now();
	const updatedAt = Date.now();
	await db
		.update(workoutSessions)
		.set({
			energyAfter: input.energyAfter,
			difficulty: input.difficulty,
			painLevel: input.painLevel,
			bodyWeightG: input.bodyWeightG,
			satisfaction: input.satisfaction,
			reflection: input.reflection,
			status: 'completed',
			endedAt,
			leftAt: endedAt,
			updatedAt
		})
		.where(eq(workoutSessions.id, session.id));
	return { id: session.id, endedAt };
}

/**
 * Cached bundle of plan templates, exercise library, previous sets, personal bests, bars,
 * plates, and settings so the user can start and run any gym or home workout offline.
 */
export async function getWorkoutStarterPack() {
	const [resolution, settings, barsList, platesList] = await Promise.all([
		resolveToday(),
		getAppSettings(),
		listBars(),
		listPlateInventory()
	]);
	const substitutionOptions = listExerciseSummaries();
	const homeSuggestionIds = homeExerciseSuggestions('');
	const lastHomeWorkout = getLastHomeWorkout();

	const completedExercises = db
		.select({
			exerciseId: workoutSessionExercises.exerciseId,
			loadType: exercises.loadType
		})
		.from(workoutSessionExercises)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
		.where(eq(workoutSessions.status, 'completed'))
		.all();
	const loadTypeByExerciseId = new Map<string, string>();
	for (const row of completedExercises) {
		if (!loadTypeByExerciseId.has(row.exerciseId)) {
			loadTypeByExerciseId.set(row.exerciseId, row.loadType);
		}
	}

	type StarterSet = {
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
		barId: string | null;
		plateConfigurationJson: string | null;
		sides: SetSides | null;
	};
	type StarterRecentSession = {
		sessionId: string;
		startedAt: number;
		endedAt: number | null;
		name: string;
		kind: string;
		sets: StarterSet[];
	};

	const exerciseHistory: Record<
		string,
		{ bests: Bests; previousSets: StarterSet[]; recentSessions: StarterRecentSession[] }
	> = {};

	for (const [exerciseId, loadType] of loadTypeByExerciseId.entries()) {
		const recentSessions = readRecentExerciseSessions(exerciseId, 3);
		exerciseHistory[exerciseId] = {
			bests: exerciseBests(exerciseId, isAssisted(loadType)),
			previousSets: recentSessions[0]?.sets ?? [],
			recentSessions
		};
	}

	let days: {
		id: string;
		name: string;
		title: string | null;
		position: number;
		weekday: number | null;
		exercises: {
			plannedExerciseId: string;
			exerciseId: string;
			position: number;
			name: string;
			loadType: string;
			measure: string;
			unilateral: boolean;
			plannedUnilateral: boolean;
			restSeconds: number;
			supersetGroup: string | null;
			targetRir: number | null;
			coachCue: string | null;
			target: {
				setCount: number;
				minReps: number | null;
				maxReps: number | null;
				durationSeconds: number | null;
				targetRir: number | null;
				cue: string | null;
			} | null;
			bests: Bests;
			previousSets: (typeof exerciseHistory)[string]['previousSets'];
			recentSessions: StarterRecentSession[];
		}[];
	}[] = [];

	if (resolution.plan) {
		const planDays = db
			.select({
				id: trainingPlanDays.id,
				name: trainingPlanDays.name,
				title: trainingPlanDays.title,
				position: trainingPlanDays.position
			})
			.from(trainingPlanDays)
			.where(eq(trainingPlanDays.planId, resolution.plan.id))
			.orderBy(asc(trainingPlanDays.position))
			.all();
		const weekdays = new Map(
			resolution.plan.scheduleMode === 'weekly'
				? db
						.select({ dayId: planScheduleSlots.planDayId, weekday: planScheduleSlots.weekday })
						.from(planScheduleSlots)
						.where(eq(planScheduleSlots.planId, resolution.plan.id))
						.all()
						.map((slot) => [slot.dayId, slot.weekday])
				: []
		);
		days = planDays.map((day) => {
			const rows = db
				.select({
					plannedExerciseId: plannedExercises.id,
					exerciseId: plannedExercises.exerciseId,
					position: plannedExercises.position,
					name: exercises.name,
					loadType: exercises.loadType,
					measure: exercises.measure,
					unilateral: exercises.unilateral,
					plannedUnilateral: plannedExercises.isUnilateral,
					restSeconds: plannedExercises.restSeconds,
					defaultRestSeconds: exercises.defaultRestSeconds,
					supersetGroup: plannedExercises.supersetGroup,
					targetRir: plannedExercises.targetRir,
					coachCue: plannedExercises.notes
				})
				.from(plannedExercises)
				.innerJoin(exercises, eq(plannedExercises.exerciseId, exercises.id))
				.where(eq(plannedExercises.planDayId, day.id))
				.orderBy(asc(plannedExercises.position))
				.all();
			return {
				...day,
				weekday: weekdays.get(day.id) ?? null,
				exercises: rows.map((row) => {
					const plannedTargets = db
						.select({
							minReps: plannedSets.minReps,
							maxReps: plannedSets.maxReps,
							durationSeconds: plannedSets.targetDurationSeconds
						})
						.from(plannedSets)
						.where(eq(plannedSets.plannedExerciseId, row.plannedExerciseId))
						.orderBy(asc(plannedSets.position))
						.all();
					const history = exerciseHistory[row.exerciseId] ?? {
						bests: emptyBests(),
						previousSets: [],
						recentSessions: []
					};
					return {
						plannedExerciseId: row.plannedExerciseId,
						exerciseId: row.exerciseId,
						position: row.position,
						name: row.name,
						loadType: row.loadType,
						measure: row.measure,
						unilateral: row.unilateral === 1 || row.plannedUnilateral === 1,
						plannedUnilateral: row.plannedUnilateral === 1,
						restSeconds: row.restSeconds ?? row.defaultRestSeconds,
						supersetGroup: row.supersetGroup,
						targetRir: row.targetRir,
						coachCue: row.coachCue,
						target: plannedTargets.length
							? {
									setCount: plannedTargets.length,
									minReps: plannedTargets[0].minReps,
									maxReps: plannedTargets[0].maxReps,
									durationSeconds: plannedTargets[0].durationSeconds,
									targetRir: row.targetRir,
									cue: row.coachCue
								}
							: null,
						bests: history.bests,
						previousSets: history.previousSets,
						recentSessions: history.recentSessions
					};
				})
			};
		});
	}

	return {
		plan: resolution.plan,
		nextDayId: resolution.nextDay?.id ?? null,
		restDay: resolution.restDay,
		lastSession: resolution.lastSession,
		lastHomeWorkout,
		days,
		substitutionOptions,
		exerciseHistory,
		homeSuggestionIds,
		settings,
		bars: barsList,
		plates: platesList,
		cachedAt: Date.now()
	};
}

function readRecentExerciseSessions(exerciseId: string, limit = 3) {
	const rows = db
		.select({
			sessionId: workoutSessions.id,
			startedAt: workoutSessions.startedAt,
			endedAt: workoutSessions.endedAt,
			kind: workoutSessions.kind,
			dayName: trainingPlanDays.name,
			dayTitle: trainingPlanDays.title,
			id: workoutSets.id,
			position: workoutSets.position,
			type: workoutSets.type,
			loadType: workoutSets.loadType,
			reps: workoutSets.reps,
			durationSeconds: workoutSets.durationSeconds,
			boutsJson: workoutSets.boutsJson,
			displayWeightG: workoutSets.displayWeightG,
			rir: workoutSets.rir,
			rpeX10: workoutSets.rpeX10,
			notes: workoutSets.notes,
			barId: workoutSets.barId,
			plateConfigurationJson: workoutSets.plateConfigurationJson,
			...sideSelection
		})
		.from(workoutSets)
		.innerJoin(
			workoutSessionExercises,
			eq(workoutSets.sessionExerciseId, workoutSessionExercises.id)
		)
		.innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
		.leftJoin(trainingPlanDays, eq(workoutSessions.trainingPlanDayId, trainingPlanDays.id))
		.where(
			and(
				eq(workoutSessionExercises.exerciseId, exerciseId),
				eq(workoutSessions.status, 'completed')
			)
		)
		.orderBy(
			desc(workoutSessions.startedAt),
			asc(workoutSessionExercises.position),
			asc(workoutSets.position)
		)
		.all();

	const sessions = new Map<
		string,
		{
			sessionId: string;
			startedAt: number;
			endedAt: number | null;
			name: string;
			kind: string;
			sets: Array<{
				id: string;
				position: number;
				type: string;
				loadType: string;
				reps: number | null;
				durationSeconds: number | null;
				bouts: number[] | null;
				displayWeightG: number | null;
				rir: number | null;
				rpeX10: number | null;
				notes: string | null;
				barId: string | null;
				plateConfigurationJson: string | null;
				sides: SetSides | null;
			}>;
		}
	>();

	for (const row of rows) {
		let bucket = sessions.get(row.sessionId);
		if (!bucket) {
			if (sessions.size >= limit) break;
			bucket = {
				sessionId: row.sessionId,
				startedAt: row.startedAt,
				endedAt: row.endedAt,
				name: sessionName(row),
				kind: row.kind,
				sets: []
			};
			sessions.set(row.sessionId, bucket);
		}
		bucket.sets.push(
			withSides(
				withBouts({
					id: row.id,
					position: row.position,
					type: row.type,
					loadType: row.loadType,
					reps: row.reps,
					durationSeconds: row.durationSeconds,
					boutsJson: row.boutsJson,
					displayWeightG: row.displayWeightG,
					rir: row.rir,
					rpeX10: row.rpeX10,
					notes: row.notes,
					barId: row.barId,
					plateConfigurationJson: row.plateConfigurationJson,
					weightLeftG: row.weightLeftG,
					weightRightG: row.weightRightG,
					repsLeft: row.repsLeft,
					repsRight: row.repsRight,
					durationLeftSeconds: row.durationLeftSeconds,
					durationRightSeconds: row.durationRightSeconds
				})
			)
		);
	}

	return [...sessions.values()];
}

function loggedSetsInSession(sessionId: string) {
	return (
		db
			.select({ value: count() })
			.from(workoutSets)
			.innerJoin(
				workoutSessionExercises,
				eq(workoutSets.sessionExerciseId, workoutSessionExercises.id)
			)
			.where(eq(workoutSessionExercises.sessionId, sessionId))
			.get()?.value ?? 0
	);
}

type RestDay = {
	id: string;
	name: string;
	title: string | null;
	weekday: number;
	daysAway: number;
};

export async function resolveToday() {
	const plan = await getActivePlan();
	// Home workouts are outside the plan: the rotation and "last trained" follow the gym.
	const lastSession = await getLastCompletedSession('gym');
	const activeWorkout = await getActiveWorkout();

	let nextDay: { id: string; name: string | null; title: string | null } | null = null;
	// With a weekly schedule, a weekday with nothing mapped is a rest day; Today then
	// names the next scheduled session instead of pulling one forward.
	let restDay: RestDay | null = null;

	if (plan) {
		const days = await getPlanDays(plan.id);
		const orderedIds = orderDaysByPosition(days.map((d) => ({ id: d.id, position: d.position })));
		const slots =
			plan.scheduleMode === 'weekly'
				? await db
						.select({ planDayId: planScheduleSlots.planDayId, weekday: planScheduleSlots.weekday })
						.from(planScheduleSlots)
						.where(eq(planScheduleSlots.planId, plan.id))
				: [];
		const weekday = new Date().getDay();
		const scheduledId = resolveWeeklyDay(slots, weekday);
		const upcoming = slots.length && !scheduledId ? nextScheduledDay(slots, weekday) : null;
		const upcomingDay = upcoming && days.find((d) => d.id === upcoming.planDayId);
		if (upcoming && upcomingDay) {
			restDay = {
				id: upcomingDay.id,
				name: upcomingDay.name,
				title: upcomingDay.title,
				weekday: upcoming.weekday,
				daysAway: upcoming.daysAway
			};
		} else {
			const dayId =
				scheduledId ?? resolveSequentialDay(orderedIds, lastSession?.trainingPlanDayId ?? null);
			const found = days.find((d) => d.id === dayId);
			if (found) nextDay = { id: found.id, name: found.name, title: found.title };
		}
	}

	const exerciseCount = nextDay
		? (
				await db
					.select({ id: plannedExercises.id })
					.from(plannedExercises)
					.where(eq(plannedExercises.planDayId, nextDay.id))
			).length
		: 0;
	return {
		plan: plan ? { id: plan.id, name: plan.name, scheduleMode: plan.scheduleMode } : null,
		nextDay: nextDay ? { ...nextDay, exerciseCount } : null,
		restDay,
		lastSession: lastSession
			? { id: lastSession.id, endedAt: lastSession.endedAt, status: lastSession.status }
			: null,
		activeWorkout: activeWorkout
			? { id: activeWorkout.id, kind: activeWorkout.kind, startedAt: activeWorkout.startedAt }
			: null
	};
}

export async function getBodyOverview() {
	const weights = await db
		.select()
		.from(bodyWeightEntries)
		.orderBy(desc(bodyWeightEntries.measuredAt))
		.limit(60);
	const latest = weights[0] ?? null;
	const points = weights.map((w) => ({ measuredAt: w.measuredAt, weightG: w.weightG }));
	const avg7 = latest ? sevenDayAverage(points, Date.now()) : null;
	const activeGoals = await db.select().from(goals).where(eq(goals.status, 'active')).limit(5);
	const bodyGoal = activeGoals.find((g) => g.type === 'bodyweight') ?? null;
	return {
		latest: latest ? { weightG: latest.weightG, measuredAt: latest.measuredAt } : null,
		avg7,
		goal: bodyGoal
			? {
					id: bodyGoal.id,
					name: bodyGoal.name,
					targetValue: bodyGoal.targetValue,
					unit: bodyGoal.unit
				}
			: null
	};
}

export async function getNutritionDay(dateMs: number) {
	const start = new Date(dateMs);
	start.setHours(0, 0, 0, 0);
	const end = new Date(start.getTime() + 24 * 3600 * 1000);
	const entries = await db
		.select()
		.from(nutritionEntries)
		.where(
			and(
				gte(nutritionEntries.consumedAt, start.getTime()),
				lte(nutritionEntries.consumedAt, end.getTime() - 1)
			)
		);
	const totals = entries.reduce(
		(acc, e) => ({
			calories: acc.calories + (e.calories ?? 0),
			proteinX10: acc.proteinX10 + (e.proteinX10 ?? 0),
			carbsX10: acc.carbsX10 + (e.carbsX10 ?? 0),
			fatX10: acc.fatX10 + (e.fatX10 ?? 0)
		}),
		{ calories: 0, proteinX10: 0, carbsX10: 0, fatX10: 0 }
	);
	const targets = await db
		.select()
		.from(nutritionTargets)
		.orderBy(desc(nutritionTargets.startsAt))
		.limit(1);
	return { entries: entries.length, totals, target: targets[0] ?? null };
}

export async function getToday() {
	const [resolution, body, nutrition] = await Promise.all([
		resolveToday(),
		getBodyOverview(),
		getNutritionDay(Date.now())
	]);
	return {
		...resolution,
		lastHomeWorkout: getLastHomeWorkout(),
		body,
		nutrition,
		now: Date.now()
	};
}
