import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const trainingPlans = sqliteTable('training_plans', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	description: text('description'),
	status: text('status').notNull().default('draft'),
	scheduleMode: text('schedule_mode').notNull().default('sequential'),
	startsAt: integer('starts_at'),
	endsAt: integer('ends_at'),
	coachNotes: text('coach_notes'),
	createdAt: integer('created_at').notNull(),
	updatedAt: integer('updated_at').notNull()
});

export const trainingPlanDays = sqliteTable('training_plan_days', {
	id: text('id').primaryKey(),
	planId: text('plan_id')
		.notNull()
		.references(() => trainingPlans.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	title: text('title'),
	position: integer('position').notNull(),
	description: text('description'),
	notes: text('notes')
});

export const plannedExercises = sqliteTable('planned_exercises', {
	id: text('id').primaryKey(),
	planDayId: text('plan_day_id')
		.notNull()
		.references(() => trainingPlanDays.id, { onDelete: 'cascade' }),
	exerciseId: text('exercise_id').notNull(),
	exerciseVariantId: text('exercise_variant_id'),
	position: integer('position').notNull(),
	restSeconds: integer('rest_seconds'),
	notes: text('notes'),
	supersetGroup: text('superset_group'),
	targetRir: integer('target_rir'),
	targetRpeX10: integer('target_rpe_x10'),
	targetTempo: text('target_tempo'),
	isAmrap: integer('is_amrap').notNull().default(0),
	isFailure: integer('is_failure').notNull().default(0),
	isUnilateral: integer('is_unilateral').notNull().default(0),
	isCorrective: integer('is_corrective').notNull().default(0),
	isDropSet: integer('is_drop_set').notNull().default(0),
	alternativesJson: text('alternatives_json')
});

export const plannedSets = sqliteTable('planned_sets', {
	id: text('id').primaryKey(),
	plannedExerciseId: text('planned_exercise_id')
		.notNull()
		.references(() => plannedExercises.id, { onDelete: 'cascade' }),
	position: integer('position').notNull(),
	type: text('type').notNull().default('working'),
	minReps: integer('min_reps'),
	maxReps: integer('max_reps'),
	targetWeightG: integer('target_weight_g'),
	targetDurationSeconds: integer('target_duration_seconds'),
	rir: integer('rir'),
	rpeX10: integer('rpe_x10'),
	notes: text('notes')
});

export const planScheduleSlots = sqliteTable('plan_schedule_slots', {
	id: text('id').primaryKey(),
	planId: text('plan_id')
		.notNull()
		.references(() => trainingPlans.id, { onDelete: 'cascade' }),
	planDayId: text('plan_day_id')
		.notNull()
		.references(() => trainingPlanDays.id, { onDelete: 'cascade' }),
	weekday: integer('weekday').notNull(),
	position: integer('position').notNull().default(0)
});

export const planScheduleOverrides = sqliteTable('plan_schedule_overrides', {
	id: text('id').primaryKey(),
	planId: text('plan_id')
		.notNull()
		.references(() => trainingPlans.id, { onDelete: 'cascade' }),
	originalDate: integer('original_date').notNull(),
	newDate: integer('new_date'),
	planDayId: text('plan_day_id'),
	status: text('status').notNull().default('moved'),
	notes: text('notes')
});

export type TrainingPlan = typeof trainingPlans.$inferSelect;
export type TrainingPlanDay = typeof trainingPlanDays.$inferSelect;
export type PlannedExercise = typeof plannedExercises.$inferSelect;
export type PlannedSet = typeof plannedSets.$inferSelect;
