import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

export const workoutSessions = sqliteTable('workout_sessions', {
	id: text('id').primaryKey(),
	trainingPlanId: text('training_plan_id'),
	trainingPlanDayId: text('training_plan_day_id'),
	scheduledDate: integer('scheduled_date'),
	arrivedAt: integer('arrived_at'),
	startedAt: integer('started_at').notNull(),
	endedAt: integer('ended_at'),
	leftAt: integer('left_at'),
	bodyWeightG: integer('body_weight_g'),
	energyBefore: integer('energy_before'),
	energyAfter: integer('energy_after'),
	difficulty: integer('difficulty'),
	sleepHours: real('sleep_hours'),
	soreness: integer('soreness'),
	motivation: integer('motivation'),
	painLevel: text('pain_level'),
	notes: text('notes'),
	// Warm-up before the first exercise. Ended without a start means it was skipped;
	// both empty means the workout is still in its warm-up step.
	warmupStartedAt: integer('warmup_started_at'),
	warmupEndedAt: integer('warmup_ended_at'),
	// How the owner felt about the session when finishing it: 1 (rough) to 5 (great).
	satisfaction: integer('satisfaction'),
	reflection: text('reflection'),
	// 'gym' for a day of the training plan; 'home' for exercises done outside the plan on an
	// off-gym day. Home sessions have no plan or day and never move the plan rotation.
	kind: text('kind').notNull().default('gym'),
	status: text('status').notNull().default('active'),
	createdAt: integer('created_at').notNull(),
	updatedAt: integer('updated_at').notNull()
});

export const workoutSessionExercises = sqliteTable('workout_session_exercises', {
	id: text('id').primaryKey(),
	sessionId: text('session_id')
		.notNull()
		.references(() => workoutSessions.id, { onDelete: 'cascade' }),
	plannedExerciseId: text('planned_exercise_id'),
	exerciseId: text('exercise_id').notNull(),
	exerciseVariantId: text('exercise_variant_id'),
	position: integer('position').notNull(),
	startedAt: integer('started_at'),
	endedAt: integer('ended_at'),
	substitutedForExerciseId: text('substituted_for_exercise_id'),
	substitutionReason: text('substitution_reason'),
	painLevel: text('pain_level'),
	notes: text('notes'),
	isSkipped: integer('is_skipped').notNull().default(0),
	// Set when this exercise replaced another mid-way: the earlier one keeps its logged sets
	// and this one continues the remaining planned sets.
	continuedFromId: text('continued_from_id'),
	skipReason: text('skip_reason')
});

export const workoutSets = sqliteTable('workout_sets', {
	id: text('id').primaryKey(),
	sessionExerciseId: text('session_exercise_id')
		.notNull()
		.references(() => workoutSessionExercises.id, { onDelete: 'cascade' }),
	plannedSetId: text('planned_set_id'),
	position: integer('position').notNull(),
	type: text('type').notNull().default('working'),
	status: text('status').notNull().default('completed'),
	// A set done one side at a time keeps each side's weight and amount below; reps,
	// duration_seconds and display_weight_g then hold the stronger side.
	reps: integer('reps'),
	repsLeft: integer('reps_left'),
	repsRight: integer('reps_right'),
	weightLeftG: integer('weight_left_g'),
	weightRightG: integer('weight_right_g'),
	durationSeconds: integer('duration_seconds'),
	durationLeftSeconds: integer('duration_left_seconds'),
	durationRightSeconds: integer('duration_right_seconds'),
	// JSON array of bouts when a set was broken up (e.g. [10,10,10] seconds); reps or
	// duration_seconds hold the total.
	boutsJson: text('bouts_json'),
	loadType: text('load_type').notNull().default('machine_stack'),
	displayWeightG: integer('display_weight_g'),
	normalizedExternalWeightG: integer('normalized_external_weight_g'),
	barId: text('bar_id'),
	barWeightGSnapshot: integer('bar_weight_g_snapshot'),
	bodyWeightGSnapshot: integer('body_weight_g_snapshot'),
	addedWeightG: integer('added_weight_g'),
	assistanceWeightG: integer('assistance_weight_g'),
	equipmentId: text('equipment_id'),
	equipmentNameSnapshot: text('equipment_name_snapshot'),
	plateConfigurationJson: text('plate_configuration_json'),
	loadDetailsJson: text('load_details_json'),
	rir: integer('rir'),
	rpeX10: integer('rpe_x10'),
	isFailure: integer('is_failure').notNull().default(0),
	partialReps: integer('partial_reps'),
	targetRestSeconds: integer('target_rest_seconds'),
	startedAt: integer('started_at'),
	completedAt: integer('completed_at'),
	notes: text('notes'),
	createdAt: integer('created_at').notNull(),
	updatedAt: integer('updated_at').notNull()
});

export type WorkoutSession = typeof workoutSessions.$inferSelect;
export type WorkoutSessionExercise = typeof workoutSessionExercises.$inferSelect;
export type WorkoutSet = typeof workoutSets.$inferSelect;
