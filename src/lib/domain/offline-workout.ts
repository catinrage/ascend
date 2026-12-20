import { isAssisted } from '$lib/domain/assisted';
import { plainClone } from '$lib/domain/clone';
import type { LOAD_TYPES } from '$lib/domain/exercise-labels';
import { emptyBests, type Bests } from '$lib/domain/records';
import { strongerSide, type SetSides } from '$lib/domain/sides';

export type LoadType = (typeof LOAD_TYPES)[number][0];

export type SetType =
	'warmup' | 'working' | 'backoff' | 'drop' | 'failure' | 'amrap' | 'technique' | 'other';

export type SkipReason =
	'pain' | 'equipment_unavailable' | 'time' | 'coach_instruction' | 'fatigue' | 'other';

export type PainLevel = 'none' | 'mild' | 'moderate' | 'severe';

export type ActiveWorkoutSet = {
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

export type WorkoutSetTarget = {
	setCount: number;
	minReps: number | null;
	maxReps: number | null;
	durationSeconds: number | null;
	targetRir: number | null;
	cue: string | null;
};

export type StarterExerciseSummary = {
	id: string;
	name: string;
	loadType: string;
	measure: string;
	unilateral?: boolean;
	category: string | null;
	equipmentCategory: string | null;
	level: string | null;
	defaultRestSeconds: number;
	isLibrary: boolean;
	primaryMuscles: string[];
	secondaryMuscles: string[];
};

export type ActiveWorkoutExercise = {
	id: string;
	exerciseId: string;
	position: number;
	name: string;
	loadType: string;
	measure: string;
	unilateral: boolean;
	restSeconds: number | null;
	supersetGroup: string | null;
	plannedExerciseId: string | null;
	continuedFromId: string | null;
	targetRir: number | null;
	coachCue: string | null;
	substitutedForExerciseId: string | null;
	substitutionReason: string | null;
	isSkipped: number;
	skipReason: string | null;
	bests: Bests;
	target: WorkoutSetTarget | null;
	originalName: string | null;
	sets: ActiveWorkoutSet[];
	previousSets: ActiveWorkoutSet[];
	recentSessions?: RecentExerciseSession[];
	planned: boolean;
	continuedBy: string | null;
};

export type ActiveWorkout = {
	id: string;
	trainingPlanId: string | null;
	trainingPlanDayId: string | null;
	scheduledDate: number | null;
	arrivedAt: number | null;
	startedAt: number;
	endedAt: number | null;
	leftAt: number | null;
	bodyWeightG: number | null;
	energyBefore: number | null;
	energyAfter: number | null;
	difficulty: number | null;
	sleepHours: number | null;
	soreness: number | null;
	motivation: number | null;
	painLevel: string | null;
	notes: string | null;
	warmupStartedAt: number | null;
	warmupEndedAt: number | null;
	satisfaction: number | null;
	reflection: string | null;
	kind: string;
	status: string;
	createdAt: number;
	updatedAt: number;
	planName: string | null;
	dayName: string | null;
	substitutionOptions: StarterExerciseSummary[];
	homeSuggestionIds: string[];
	exercises: ActiveWorkoutExercise[];
};

export type RecentExerciseSession = {
	sessionId: string;
	startedAt: number;
	endedAt: number | null;
	name: string;
	kind: string;
	sets: ActiveWorkoutSet[];
};

export type ExerciseOfflineHistory = {
	bests: Bests;
	previousSets: ActiveWorkoutSet[];
	recentSessions?: RecentExerciseSession[];
};

export type StarterExerciseTemplate = {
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
	target: WorkoutSetTarget | null;
	bests: Bests;
	previousSets: ActiveWorkoutSet[];
	recentSessions?: RecentExerciseSession[];
};

export type StarterPlanDay = {
	id: string;
	name: string;
	title: string | null;
	position: number;
	weekday: number | null;
	exercises: StarterExerciseTemplate[];
};

export type StarterRestDay = {
	id: string;
	name: string;
	title: string | null;
	weekday: number;
	daysAway: number;
};

export type StarterLastHomeWorkout = {
	id: string;
	endedAt: number;
	exerciseNames: string[];
	setCount: number;
};

export type WorkoutSettingsSnapshot = {
	autoStartRestTimer: number;
	timerSound: number;
	timerVibration: number;
	wakeLockDuringWorkout: number;
	defaultRestSeconds: number;
};

export type BarSnapshot = {
	id: string;
	name: string;
	weightG: number;
};

export type PlateSnapshot = {
	weightG: number;
	availableCount: number;
};

export type WorkoutStarterPack = {
	plan: { id: string; name: string; scheduleMode: string } | null;
	nextDayId: string | null;
	restDay: StarterRestDay | null;
	lastSession: { id: string; endedAt: number | null; status: string } | null;
	lastHomeWorkout: StarterLastHomeWorkout | null;
	days: StarterPlanDay[];
	substitutionOptions: StarterExerciseSummary[];
	exerciseHistory: Record<string, ExerciseOfflineHistory>;
	homeSuggestionIds: string[];
	settings: WorkoutSettingsSnapshot | null;
	bars: BarSnapshot[];
	plates: PlateSnapshot[];
	cachedAt: number;
};

export type ActiveWorkoutSummary = {
	id: string;
	kind: string;
	startedAt: number;
};

export type SetInputValues = {
	reps: number | null;
	durationSeconds: number | null;
	bouts: number[] | null;
	displayWeightG: number;
	type: SetType;
	loadType?: LoadType;
	rir: number | null;
	rpeX10: number | null;
	notes: string | null;
	barId: string | null;
	platesPerSideG: number[] | null;
	sides: SetSides | null;
};

export type DeletedWorkoutSet = SetInputValues & {
	id: string;
	sessionExerciseId: string;
};

export type SessionReadinessInput = {
	energyBefore: number | null;
	sleepHours: number | null;
	soreness: number | null;
	motivation: number | null;
	notes: string | null;
};

export type FinishWorkoutInput = {
	energyAfter: number | null;
	difficulty: number | null;
	painLevel: PainLevel | null;
	bodyWeightG: number | null;
	satisfaction: number | null;
	reflection: string | null;
};

export type QueuedSetPayload = SetInputValues & {
	id: string;
	sessionExerciseId: string;
	completedAt: number;
};

export type QueuedUpdateSetPayload = SetInputValues & {
	id: string;
};

export type ActionMeta = {
	actionId: string;
	seq: number;
	queuedAt: number;
};

export type QueuedWorkoutAction = ActionMeta & {
	sessionId: string;
} & (
		| {
				type: 'start_gym';
				planDayId: string;
				startedAt: number;
				exerciseIds: Record<string, string>;
		  }
		| {
				type: 'start_home';
				startedAt: number;
		  }
		| {
				type: 'warmup';
				action: 'start' | 'finish' | 'skip';
				at: number;
		  }
		| {
				type: 'add_exercise';
				id: string;
				exerciseId: string;
		  }
		| {
				type: 'remove_exercise';
				sessionExerciseId: string;
		  }
		| {
				type: 'skip_exercise';
				sessionExerciseId: string;
				skipped: boolean;
				reason: SkipReason | null;
				at: number;
		  }
		| {
				type: 'substitute_exercise';
				sessionExerciseId: string;
				exerciseId: string;
				reason: string | null;
				replacementId?: string;
				at: number;
		  }
		| {
				type: 'log_set';
				set: QueuedSetPayload;
		  }
		| {
				type: 'update_set';
				set: QueuedUpdateSetPayload;
		  }
		| {
				type: 'delete_set';
				setId: string;
		  }
		| {
				type: 'update_session';
				details: SessionReadinessInput;
		  }
		| {
				type: 'finish_workout';
				endedAt: number;
				details: FinishWorkoutInput;
		  }
		| {
				type: 'cancel_workout';
		  }
	);

const DEFAULT_REST_SECONDS = 90;

/** Mirrors server-side `storedAmount()` so offline snapshots match persisted SQLite rows. */
export function normalizeLoggedSet(input: SetInputValues, loadType: string): SetInputValues {
	if (!input.sides) {
		return {
			...input,
			reps: input.reps,
			durationSeconds: input.durationSeconds,
			bouts: input.bouts ? [...input.bouts] : null,
			sides: null,
			barId: input.barId,
			platesPerSideG: input.platesPerSideG ? [...input.platesPerSideG] : null
		};
	}
	const stronger = input.sides[strongerSide(input.sides, isAssisted(loadType))];
	const timed = input.durationSeconds !== null;
	return {
		...input,
		reps: timed ? null : Math.max(1, stronger.reps ?? 0),
		durationSeconds: timed ? Math.max(1, stronger.durationSeconds ?? 0) : null,
		bouts: null,
		displayWeightG: stronger.weightG,
		barId: null,
		platesPerSideG: null,
		sides: {
			left: timed
				? { ...input.sides.left, reps: null }
				: { ...input.sides.left, durationSeconds: null },
			right: timed
				? { ...input.sides.right, reps: null }
				: { ...input.sides.right, durationSeconds: null }
		}
	};
}

/**
 * Recomputes `planned`, `continuedBy`, and remaining `target.setCount` across chains of
 * mid-exercise substitutions (`A -> B -> C`). Always reads the prescribed set count from the
 * chain root so repeated calls are completely idempotent.
 */
export function recomputeContinuations(
	exercises: ActiveWorkoutExercise[]
): ActiveWorkoutExercise[] {
	const sorted = [...exercises].sort((a, b) => a.position - b.position);
	const byId = new Map(sorted.map((exercise) => [exercise.id, exercise]));
	const nextByPrev = new Map<string, ActiveWorkoutExercise>();
	for (const exercise of sorted) {
		if (exercise.continuedFromId) nextByPrev.set(exercise.continuedFromId, exercise);
	}

	return sorted.map((exercise) => {
		let root: ActiveWorkoutExercise = exercise;
		let setsBefore = 0;
		const seen = new Set<string>([exercise.id]);
		while (root.continuedFromId && !seen.has(root.continuedFromId)) {
			const prev = byId.get(root.continuedFromId);
			if (!prev) break;
			seen.add(prev.id);
			setsBefore += prev.sets.length;
			root = prev;
		}
		const baseTarget = root.target;
		const target =
			exercise.target && baseTarget
				? {
						...exercise.target,
						setCount: Math.max(0, baseTarget.setCount - setsBefore)
					}
				: exercise.target;
		return {
			...exercise,
			planned: exercise.plannedExerciseId !== null,
			continuedBy: nextByPrev.get(exercise.id)?.name ?? null,
			target
		};
	});
}

function findExerciseOption(
	exerciseId: string,
	workout: ActiveWorkout,
	pack: WorkoutStarterPack | null
): StarterExerciseSummary | null {
	return (
		workout.substitutionOptions.find((option) => option.id === exerciseId) ??
		pack?.substitutionOptions.find((option) => option.id === exerciseId) ??
		null
	);
}

function historyForExercise(
	exerciseId: string,
	pack: WorkoutStarterPack | null
): ExerciseOfflineHistory {
	const found = pack?.exerciseHistory[exerciseId];
	if (!found) return { bests: emptyBests(), previousSets: [], recentSessions: [] };
	return {
		bests: plainClone(found.bests),
		previousSets: found.previousSets.map((set) => plainClone(set)),
		recentSessions: (found.recentSessions ?? []).map((session) => ({
			...session,
			sets: session.sets.map((set) => plainClone(set))
		}))
	};
}

function computeHomeSuggestions(
	exercises: ActiveWorkoutExercise[],
	pack: WorkoutStarterPack | null
): string[] {
	const source = pack?.homeSuggestionIds ?? [];
	const inWorkout = new Set(exercises.map((exercise) => exercise.exerciseId));
	return source.filter((id) => !inWorkout.has(id));
}

function baseSession(
	id: string,
	kind: 'gym' | 'home',
	startedAt: number,
	trainingPlanId: string | null,
	trainingPlanDayId: string | null,
	planName: string | null,
	dayName: string | null,
	substitutionOptions: StarterExerciseSummary[],
	homeSuggestionIds: string[],
	exercises: ActiveWorkoutExercise[]
): ActiveWorkout {
	return {
		id,
		trainingPlanId,
		trainingPlanDayId,
		scheduledDate: startedAt,
		arrivedAt: startedAt,
		startedAt,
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
		warmupStartedAt: null,
		warmupEndedAt: null,
		satisfaction: null,
		reflection: null,
		kind,
		status: 'active',
		createdAt: startedAt,
		updatedAt: startedAt,
		planName,
		dayName,
		substitutionOptions,
		homeSuggestionIds,
		exercises
	};
}

export function createOfflineGymWorkout(
	pack: WorkoutStarterPack | null,
	options?: {
		id?: string;
		planDayId?: string;
		startedAt?: number;
		exerciseIdFactory?: () => string;
	}
): {
	workout: ActiveWorkout;
	planDayId: string;
	startedAt: number;
	exerciseIds: Record<string, string>;
} {
	if (!pack?.plan) {
		throw new Error('Connect once to load your training plan before starting offline.');
	}
	if (!options?.planDayId && pack.restDay) {
		throw new Error('Today is a rest day in your schedule. Choose a day on Train to train anyway.');
	}
	const chosenDayId = options?.planDayId ?? pack.nextDayId;
	const day = pack.days.find((item) => item.id === chosenDayId);
	if (!day) {
		throw new Error('That day is not available offline yet. Reconnect once to refresh your plan.');
	}

	const sessionId = options?.id ?? crypto.randomUUID();
	const startedAt = options?.startedAt ?? Date.now();
	const makeId = options?.exerciseIdFactory ?? (() => crypto.randomUUID());
	const exerciseIds: Record<string, string> = {};
	const exercises: ActiveWorkoutExercise[] = day.exercises.map((template) => {
		const id = makeId();
		exerciseIds[template.plannedExerciseId] = id;
		return {
			id,
			exerciseId: template.exerciseId,
			position: template.position,
			name: template.name,
			loadType: template.loadType,
			measure: template.measure,
			unilateral: template.unilateral,
			restSeconds: template.restSeconds,
			supersetGroup: template.supersetGroup,
			plannedExerciseId: template.plannedExerciseId,
			continuedFromId: null,
			targetRir: template.targetRir,
			coachCue: template.coachCue,
			substitutedForExerciseId: null,
			substitutionReason: null,
			isSkipped: 0,
			skipReason: null,
			bests: plainClone(template.bests),
			target: template.target ? { ...template.target } : null,
			originalName: null,
			sets: [],
			previousSets: template.previousSets.map((set) => plainClone(set)),
			recentSessions: (template.recentSessions ?? []).map((session) => ({
				...session,
				sets: session.sets.map((set) => plainClone(set))
			})),
			planned: true,
			continuedBy: null
		};
	});

	return {
		workout: baseSession(
			sessionId,
			'gym',
			startedAt,
			pack.plan.id,
			day.id,
			pack.plan.name,
			day.title ?? day.name,
			pack.substitutionOptions,
			[],
			recomputeContinuations(exercises)
		),
		planDayId: day.id,
		startedAt,
		exerciseIds
	};
}

export function createOfflineHomeWorkout(
	pack: WorkoutStarterPack | null,
	options?: { id?: string; startedAt?: number }
): { workout: ActiveWorkout; startedAt: number } {
	if (!pack) {
		throw new Error('Connect once to cache your exercise library before starting offline.');
	}
	const sessionId = options?.id ?? crypto.randomUUID();
	const startedAt = options?.startedAt ?? Date.now();
	return {
		workout: baseSession(
			sessionId,
			'home',
			startedAt,
			null,
			null,
			null,
			null,
			pack.substitutionOptions,
			[...pack.homeSuggestionIds],
			[]
		),
		startedAt
	};
}

export function applyWarmup(
	workout: ActiveWorkout,
	action: 'start' | 'finish' | 'skip',
	at: number
): ActiveWorkout {
	if (workout.warmupEndedAt !== null) {
		throw new Error('The warm-up is already done.');
	}
	const changes =
		action === 'start'
			? { warmupStartedAt: workout.warmupStartedAt ?? at }
			: action === 'finish'
				? { warmupEndedAt: at }
				: { warmupStartedAt: null, warmupEndedAt: at };
	return { ...workout, ...changes, updatedAt: at };
}

export function applyAddExercise(
	workout: ActiveWorkout,
	input: { id: string; exerciseId: string },
	pack: WorkoutStarterPack | null,
	at: number
): ActiveWorkout {
	const option = findExerciseOption(input.exerciseId, workout, pack);
	if (!option) {
		throw new Error('That exercise is not available.');
	}
	const maxPos = workout.exercises.reduce(
		(highest, exercise) => Math.max(highest, exercise.position),
		-1
	);
	const history = historyForExercise(option.id, pack);
	const nextExercise: ActiveWorkoutExercise = {
		id: input.id,
		exerciseId: option.id,
		position: maxPos + 1,
		name: option.name,
		loadType: option.loadType,
		measure: option.measure,
		unilateral: Boolean(option.unilateral),
		restSeconds: option.defaultRestSeconds ?? DEFAULT_REST_SECONDS,
		supersetGroup: null,
		plannedExerciseId: null,
		continuedFromId: null,
		targetRir: null,
		coachCue: null,
		substitutedForExerciseId: null,
		substitutionReason: null,
		isSkipped: 0,
		skipReason: null,
		bests: history.bests,
		target: null,
		originalName: null,
		sets: [],
		previousSets: history.previousSets,
		recentSessions: history.recentSessions,
		planned: false,
		continuedBy: null
	};
	const exercises = recomputeContinuations([...workout.exercises, nextExercise]);
	return {
		...workout,
		exercises,
		homeSuggestionIds:
			workout.kind === 'home'
				? pack
					? computeHomeSuggestions(exercises, pack)
					: workout.homeSuggestionIds.filter((id) => id !== option.id)
				: workout.homeSuggestionIds,
		updatedAt: at
	};
}

export function applyRemoveExercise(
	workout: ActiveWorkout,
	sessionExerciseId: string,
	pack: WorkoutStarterPack | null,
	at: number
): ActiveWorkout {
	const row = workout.exercises.find((exercise) => exercise.id === sessionExerciseId);
	if (!row) {
		throw new Error('Exercise not found in this workout.');
	}
	if (row.plannedExerciseId !== null || row.continuedFromId !== null) {
		throw new Error('This exercise is part of the plan. Skip it instead of removing it.');
	}
	if (row.sets.length > 0) {
		throw new Error('This exercise has logged sets. Remove them first.');
	}
	const exercises = recomputeContinuations(
		workout.exercises.filter((exercise) => exercise.id !== sessionExerciseId)
	);
	return {
		...workout,
		exercises,
		homeSuggestionIds:
			workout.kind === 'home'
				? pack
					? computeHomeSuggestions(exercises, pack)
					: workout.homeSuggestionIds
				: workout.homeSuggestionIds,
		updatedAt: at
	};
}

export function applySkipExercise(
	workout: ActiveWorkout,
	input: { sessionExerciseId: string; skipped: boolean; reason: SkipReason | null },
	at: number
): ActiveWorkout {
	const exists = workout.exercises.some((exercise) => exercise.id === input.sessionExerciseId);
	if (!exists) {
		throw new Error('Exercise not found in this workout.');
	}
	return {
		...workout,
		exercises: workout.exercises.map((exercise) =>
			exercise.id === input.sessionExerciseId
				? {
						...exercise,
						isSkipped: input.skipped ? 1 : 0,
						skipReason: input.skipped ? input.reason : null
					}
				: exercise
		),
		updatedAt: at
	};
}

export function applySubstituteExercise(
	workout: ActiveWorkout,
	input: {
		sessionExerciseId: string;
		exerciseId: string;
		reason: string | null;
		replacementId?: string;
	},
	pack: WorkoutStarterPack | null,
	at: number
): { workout: ActiveWorkout; resultingExerciseId: string; replacementId?: string } {
	const current = workout.exercises.find((exercise) => exercise.id === input.sessionExerciseId);
	if (!current) {
		throw new Error('Exercise not found in this workout.');
	}
	const option = findExerciseOption(input.exerciseId, workout, pack);
	if (!option) {
		throw new Error('That exercise is not available.');
	}
	const alreadyContinued = workout.exercises.some(
		(exercise) => exercise.continuedFromId === current.id
	);
	if (alreadyContinued) {
		throw new Error('You already switched away from this exercise. Replace the new one instead.');
	}

	const history = historyForExercise(option.id, pack);
	if (current.sets.length === 0) {
		const originalExerciseId = current.substitutedForExerciseId ?? current.exerciseId;
		const restoringOriginal = option.id === originalExerciseId;
		const originalOption = restoringOriginal
			? null
			: findExerciseOption(originalExerciseId, workout, pack);
		const plannedTemplate = current.plannedExerciseId
			? pack?.days
					.flatMap((day) => day.exercises)
					.find((item) => item.plannedExerciseId === current.plannedExerciseId)
			: undefined;
		const exercises = recomputeContinuations(
			workout.exercises.map((exercise) =>
				exercise.id === current.id
					? {
							...exercise,
							exerciseId: option.id,
							name: option.name,
							loadType: option.loadType,
							measure: option.measure,
							unilateral: Boolean(option.unilateral) || Boolean(plannedTemplate?.plannedUnilateral),
							restSeconds:
								exercise.plannedExerciseId !== null
									? exercise.restSeconds
									: (option.defaultRestSeconds ?? DEFAULT_REST_SECONDS),
							substitutedForExerciseId: restoringOriginal ? null : originalExerciseId,
							originalName: restoringOriginal
								? null
								: (exercise.originalName ?? originalOption?.name ?? exercise.name),
							substitutionReason: restoringOriginal ? null : input.reason,
							bests: history.bests,
							previousSets: history.previousSets,
							recentSessions: history.recentSessions
						}
					: exercise
			)
		);
		return {
			workout: {
				...workout,
				exercises,
				homeSuggestionIds:
					workout.kind === 'home' && pack
						? computeHomeSuggestions(exercises, pack)
						: workout.homeSuggestionIds,
				updatedAt: at
			},
			resultingExerciseId: current.id
		};
	}

	if (option.id === current.exerciseId) {
		throw new Error('That is the exercise you are already doing.');
	}
	const replacementId = input.replacementId ?? crypto.randomUUID();
	const nextExercise: ActiveWorkoutExercise = {
		id: replacementId,
		exerciseId: option.id,
		position: current.position + 1,
		name: option.name,
		loadType: option.loadType,
		measure: option.measure,
		unilateral: Boolean(option.unilateral),
		restSeconds: current.restSeconds ?? option.defaultRestSeconds ?? DEFAULT_REST_SECONDS,
		supersetGroup: current.supersetGroup,
		plannedExerciseId: current.plannedExerciseId,
		continuedFromId: current.id,
		targetRir: current.targetRir,
		coachCue: current.coachCue,
		substitutedForExerciseId: current.exerciseId,
		substitutionReason: input.reason,
		isSkipped: 0,
		skipReason: null,
		bests: history.bests,
		target: current.target ? { ...current.target } : null,
		originalName: current.name,
		sets: [],
		previousSets: history.previousSets,
		recentSessions: history.recentSessions,
		planned: current.plannedExerciseId !== null,
		continuedBy: null
	};
	const shifted = workout.exercises.map((exercise) =>
		exercise.position > current.position
			? { ...exercise, position: exercise.position + 1 }
			: exercise
	);
	const exercises = recomputeContinuations([...shifted, nextExercise]);
	return {
		workout: {
			...workout,
			exercises,
			homeSuggestionIds:
				workout.kind === 'home' && pack
					? computeHomeSuggestions(exercises, pack)
					: workout.homeSuggestionIds,
			updatedAt: at
		},
		resultingExerciseId: replacementId,
		replacementId
	};
}

function assertBarValid(
	input: SetInputValues,
	bars: BarSnapshot[]
): { barId: string | null; platesPerSideG: number[] | null } {
	if (input.sides) return { barId: null, platesPerSideG: null };
	if (input.barId) {
		const bar = bars.find((item) => item.id === input.barId);
		if (bar && input.displayWeightG < bar.weightG) {
			throw new Error('Total weight cannot be lighter than the selected bar.');
		}
	}
	return {
		barId: input.barId,
		platesPerSideG: input.platesPerSideG
	};
}

function assertMatchingAmount(
	exercise: { name: string; measure: string },
	input: { reps: number | null; durationSeconds: number | null }
) {
	if (exercise.measure === 'duration' && input.durationSeconds === null) {
		throw new Error(`${exercise.name} is timed. Log how long the set lasted.`);
	}
	if (exercise.measure !== 'duration' && input.reps === null) {
		throw new Error(`${exercise.name} is counted in reps. Log the reps for the set.`);
	}
}

export function applyLogSet(
	workout: ActiveWorkout,
	input: SetInputValues & { id: string; sessionExerciseId: string },
	bars: BarSnapshot[],
	at: number
): { workout: ActiveWorkout; set: ActiveWorkoutSet; queuedSet: QueuedSetPayload } {
	const exercise = workout.exercises.find((item) => item.id === input.sessionExerciseId);
	if (!exercise) {
		throw new Error('Exercise not found in this workout.');
	}
	assertMatchingAmount(exercise, input);
	const effectiveLoadType = input.loadType ?? exercise.loadType;
	const normalized = normalizeLoggedSet(input, effectiveLoadType);
	const barInfo = assertBarValid(normalized, bars);
	const lastPosition = exercise.sets.reduce((maxPos, set) => Math.max(maxPos, set.position), -1);
	const newSet: ActiveWorkoutSet = {
		id: input.id,
		position: lastPosition + 1,
		type: normalized.type,
		loadType: effectiveLoadType,
		reps: normalized.reps,
		durationSeconds: normalized.durationSeconds,
		bouts: normalized.bouts,
		displayWeightG: normalized.displayWeightG,
		rir: normalized.rir,
		rpeX10: normalized.rpeX10,
		notes: normalized.notes,
		barId: barInfo.barId,
		plateConfigurationJson: barInfo.platesPerSideG ? JSON.stringify(barInfo.platesPerSideG) : null,
		sides: normalized.sides
	};
	const queuedSet: QueuedSetPayload = {
		id: input.id,
		sessionExerciseId: exercise.id,
		completedAt: at,
		loadType: input.loadType,
		reps: normalized.reps,
		durationSeconds: normalized.durationSeconds,
		bouts: normalized.bouts,
		displayWeightG: normalized.displayWeightG,
		type: normalized.type,
		rir: normalized.rir,
		rpeX10: normalized.rpeX10,
		notes: normalized.notes,
		barId: barInfo.barId,
		platesPerSideG: barInfo.platesPerSideG,
		sides: normalized.sides
	};
	const exercises = recomputeContinuations(
		workout.exercises.map((item) =>
			item.id === exercise.id
				? { ...item, loadType: effectiveLoadType, sets: [...item.sets, newSet] }
				: item
		)
	);
	return { workout: { ...workout, exercises, updatedAt: at }, set: newSet, queuedSet };
}

export function applyUpdateSet(
	workout: ActiveWorkout,
	input: SetInputValues & { id: string },
	bars: BarSnapshot[],
	at: number
): { workout: ActiveWorkout; queuedSet: QueuedUpdateSetPayload } {
	const exercise = workout.exercises.find((item) => item.sets.some((set) => set.id === input.id));
	if (!exercise) {
		throw new Error('Set not found in this workout.');
	}
	assertMatchingAmount(exercise, input);
	const currentSet = exercise.sets.find((set) => set.id === input.id);
	const effectiveLoadType = input.loadType ?? currentSet?.loadType ?? exercise.loadType;
	const normalized = normalizeLoggedSet(input, effectiveLoadType);
	const barInfo = assertBarValid(normalized, bars);
	const queuedSet: QueuedUpdateSetPayload = {
		id: input.id,
		loadType: input.loadType,
		reps: normalized.reps,
		durationSeconds: normalized.durationSeconds,
		bouts: normalized.bouts,
		displayWeightG: normalized.displayWeightG,
		type: normalized.type,
		rir: normalized.rir,
		rpeX10: normalized.rpeX10,
		notes: normalized.notes,
		barId: barInfo.barId,
		platesPerSideG: barInfo.platesPerSideG,
		sides: normalized.sides
	};
	const exercises = workout.exercises.map((item) =>
		item.id === exercise.id
			? {
					...item,
					loadType: input.loadType ? effectiveLoadType : item.loadType,
					sets: item.sets.map((set) =>
						set.id === input.id
							? {
									...set,
									type: normalized.type,
									loadType: effectiveLoadType,
									reps: normalized.reps,
									durationSeconds: normalized.durationSeconds,
									bouts: normalized.bouts,
									displayWeightG: normalized.displayWeightG,
									rir: normalized.rir,
									rpeX10: normalized.rpeX10,
									notes: normalized.notes,
									barId: barInfo.barId,
									plateConfigurationJson: barInfo.platesPerSideG
										? JSON.stringify(barInfo.platesPerSideG)
										: null,
									sides: normalized.sides
								}
							: set
					)
				}
			: item
	);
	return { workout: { ...workout, exercises, updatedAt: at }, queuedSet };
}

export function applyDeleteLatestSet(
	workout: ActiveWorkout,
	setId: string,
	at: number
): { workout: ActiveWorkout; deleted: DeletedWorkoutSet } {
	const exercise = workout.exercises.find((item) => item.sets.some((set) => set.id === setId));
	if (!exercise) {
		throw new Error('Set not found in this workout.');
	}
	const latest = exercise.sets.at(-1);
	if (latest?.id !== setId) {
		throw new Error('Only the latest set for an exercise can be removed.');
	}
	if ((latest.reps === null && latest.durationSeconds === null) || latest.displayWeightG === null) {
		throw new Error('This set cannot be restored safely.');
	}
	const deleted: DeletedWorkoutSet = {
		id: latest.id,
		sessionExerciseId: exercise.id,
		reps: latest.reps,
		durationSeconds: latest.durationSeconds,
		bouts: latest.bouts ? [...latest.bouts] : null,
		displayWeightG: latest.displayWeightG,
		type: latest.type as SetType,
		loadType: latest.loadType as LoadType | undefined,
		rir: latest.rir,
		rpeX10: latest.rpeX10,
		notes: latest.notes,
		barId: latest.barId,
		platesPerSideG: latest.plateConfigurationJson
			? (JSON.parse(latest.plateConfigurationJson) as number[])
			: null,
		sides: latest.sides ? plainClone(latest.sides) : null
	};
	const exercises = recomputeContinuations(
		workout.exercises.map((item) =>
			item.id === exercise.id
				? { ...item, sets: item.sets.filter((set) => set.id !== setId) }
				: item
		)
	);
	return { workout: { ...workout, exercises, updatedAt: at }, deleted };
}

export function applyUpdateSessionDetails(
	workout: ActiveWorkout,
	details: SessionReadinessInput,
	at: number
): ActiveWorkout {
	return {
		...workout,
		energyBefore: details.energyBefore,
		sleepHours: details.sleepHours,
		soreness: details.soreness,
		motivation: details.motivation,
		notes: details.notes,
		updatedAt: at
	};
}

export function validateFinishWorkout(workout: ActiveWorkout) {
	const totalSets = workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
	if (workout.kind === 'home' && totalSets === 0) {
		throw new Error('Log at least one set before finishing, or cancel the home workout.');
	}
}

export function nextActionSeq(queue: QueuedWorkoutAction[]): number {
	return queue.reduce((highest, action) => Math.max(highest, action.seq), 0) + 1;
}

export function coalesceLogSet(
	queue: QueuedWorkoutAction[],
	sessionId: string,
	set: QueuedSetPayload,
	meta: ActionMeta
): QueuedWorkoutAction[] {
	return [...queue, { ...meta, type: 'log_set', sessionId, set }];
}

export function coalesceUpdateSet(
	queue: QueuedWorkoutAction[],
	sessionId: string,
	set: QueuedUpdateSetPayload,
	inFlightActionId: string | null,
	meta: ActionMeta
): QueuedWorkoutAction[] {
	const unsentLogIndex = queue.findIndex(
		(action) =>
			action.actionId !== inFlightActionId &&
			action.sessionId === sessionId &&
			action.type === 'log_set' &&
			action.set.id === set.id
	);
	if (unsentLogIndex !== -1) {
		return queue.map((action, index) => {
			if (index !== unsentLogIndex || action.type !== 'log_set') return action;
			return {
				...action,
				set: {
					...action.set,
					...set
				}
			};
		});
	}
	const unsentUpdateIndex = queue.findIndex(
		(action) =>
			action.actionId !== inFlightActionId &&
			action.sessionId === sessionId &&
			action.type === 'update_set' &&
			action.set.id === set.id
	);
	if (unsentUpdateIndex !== -1) {
		return queue.map((action, index) =>
			index === unsentUpdateIndex && action.type === 'update_set' ? { ...action, set } : action
		);
	}
	return [...queue, { ...meta, type: 'update_set', sessionId, set }];
}

export function coalesceDeleteSet(
	queue: QueuedWorkoutAction[],
	sessionId: string,
	setId: string,
	inFlightActionId: string | null,
	meta: ActionMeta
): QueuedWorkoutAction[] {
	const unsentLogIndex = queue.findIndex(
		(action) =>
			action.actionId !== inFlightActionId &&
			action.sessionId === sessionId &&
			action.type === 'log_set' &&
			action.set.id === setId
	);
	const withoutUnsentSetUpdates = queue.filter(
		(action) =>
			!(
				action.actionId !== inFlightActionId &&
				action.sessionId === sessionId &&
				action.type === 'update_set' &&
				action.set.id === setId
			)
	);
	if (unsentLogIndex !== -1) {
		const targetActionId = queue[unsentLogIndex].actionId;
		return withoutUnsentSetUpdates.filter((action) => action.actionId !== targetActionId);
	}
	return [...withoutUnsentSetUpdates, { ...meta, type: 'delete_set', sessionId, setId }];
}

export function coalesceRemoveExercise(
	queue: QueuedWorkoutAction[],
	sessionId: string,
	sessionExerciseId: string,
	inFlightActionId: string | null,
	meta: ActionMeta
): QueuedWorkoutAction[] {
	const unsentAddIndex = queue.findIndex(
		(action) =>
			action.actionId !== inFlightActionId &&
			action.sessionId === sessionId &&
			action.type === 'add_exercise' &&
			action.id === sessionExerciseId
	);
	const filtered = queue.filter(
		(action) =>
			!(
				action.actionId !== inFlightActionId &&
				action.sessionId === sessionId &&
				((action.type === 'skip_exercise' && action.sessionExerciseId === sessionExerciseId) ||
					(action.type === 'substitute_exercise' && action.sessionExerciseId === sessionExerciseId))
			)
	);
	if (unsentAddIndex !== -1) {
		const addActionId = queue[unsentAddIndex].actionId;
		return filtered.filter((action) => action.actionId !== addActionId);
	}
	return [...filtered, { ...meta, type: 'remove_exercise', sessionId, sessionExerciseId }];
}

export function coalesceUpdateSession(
	queue: QueuedWorkoutAction[],
	sessionId: string,
	details: SessionReadinessInput,
	inFlightActionId: string | null,
	meta: ActionMeta
): QueuedWorkoutAction[] {
	let lastFinishIndex = -1;
	for (let i = 0; i < queue.length; i += 1) {
		if (queue[i].sessionId === sessionId && queue[i].type === 'finish_workout') {
			lastFinishIndex = i;
		}
	}
	const existingIndex = queue.findIndex(
		(action, index) =>
			index > lastFinishIndex &&
			action.actionId !== inFlightActionId &&
			action.sessionId === sessionId &&
			action.type === 'update_session'
	);
	if (existingIndex !== -1) {
		return queue.map((action, index) =>
			index === existingIndex && action.type === 'update_session' ? { ...action, details } : action
		);
	}
	return [...queue, { ...meta, type: 'update_session', sessionId, details }];
}

export function coalesceFinishWorkout(
	queue: QueuedWorkoutAction[],
	sessionId: string,
	endedAt: number,
	details: FinishWorkoutInput,
	meta: ActionMeta
): QueuedWorkoutAction[] {
	return [...queue, { ...meta, type: 'finish_workout', sessionId, endedAt, details }];
}

export function coalesceCancelWorkout(
	queue: QueuedWorkoutAction[],
	sessionId: string,
	inFlightActionId: string | null,
	meta: ActionMeta
): QueuedWorkoutAction[] {
	const hasUnsentStart = queue.some(
		(action) =>
			action.actionId !== inFlightActionId &&
			action.sessionId === sessionId &&
			(action.type === 'start_gym' || action.type === 'start_home')
	);
	if (hasUnsentStart) {
		return queue.filter((action) => action.sessionId !== sessionId);
	}
	const kept = queue.filter(
		(action) => action.sessionId !== sessionId || action.actionId === inFlightActionId
	);
	return [...kept, { ...meta, type: 'cancel_workout', sessionId }];
}

export function unsyncedSetIdsForSession(
	queue: QueuedWorkoutAction[],
	sessionId: string
): string[] {
	const ids = new Set<string>();
	for (const action of queue) {
		if (action.sessionId !== sessionId) continue;
		if (action.type === 'log_set' || action.type === 'update_set') {
			ids.add(action.set.id);
		}
	}
	return [...ids];
}

export function buildOfflineTrainOverview(
	pack: WorkoutStarterPack | null,
	activeWorkout: ActiveWorkoutSummary | null
) {
	return {
		overview: pack?.plan
			? {
					plan: pack.plan,
					days: pack.days.map((day) => ({
						id: day.id,
						name: day.name,
						title: day.title,
						position: day.position,
						exerciseCount: day.exercises.length,
						weekday: day.weekday
					}))
				}
			: null,
		nextDayId: pack?.nextDayId ?? null,
		restDay: pack?.restDay ?? null,
		activeWorkout,
		lastHomeWorkout: pack?.lastHomeWorkout ?? null
	};
}

export function buildOfflineTodayView(
	pack: WorkoutStarterPack | null,
	activeWorkout: ActiveWorkoutSummary | null
) {
	const nextDay = pack?.nextDayId
		? (pack.days.find((day) => day.id === pack.nextDayId) ?? null)
		: null;
	return {
		plan: pack?.plan ?? null,
		nextDay: nextDay
			? {
					id: nextDay.id,
					name: nextDay.name,
					title: nextDay.title,
					exerciseCount: nextDay.exercises.length
				}
			: null,
		restDay: pack?.restDay ?? null,
		lastSession: pack?.lastSession ?? null,
		activeWorkout,
		lastHomeWorkout: pack?.lastHomeWorkout ?? null,
		body: { latest: null, avg7: null, goal: null },
		nutrition: {
			entries: 0,
			totals: { calories: 0, proteinX10: 0, carbsX10: 0, fatX10: 0 },
			target: null
		},
		now: Date.now()
	};
}
