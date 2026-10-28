import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

export const exercises = sqliteTable('exercises', {
	id: text('id').primaryKey(),
	name: text('name').notNull().unique(),
	alternativeName: text('alternative_name'),
	description: text('description'),
	instructions: text('instructions'),
	personalCues: text('personal_cues'),
	loadType: text('load_type').notNull().default('machine_stack'),
	// 'reps' or 'duration': whether sets are counted in reps or timed in seconds.
	measure: text('measure').notNull().default('reps'),
	// 1 when each side is done on its own (concentration curl, side plank): sets are logged
	// with a weight and amount per side.
	unilateral: integer('unilateral').notNull().default(0),
	defaultRestSeconds: integer('default_rest_seconds').notNull().default(90),
	defaultEquipmentId: text('default_equipment_id'),
	defaultBarId: text('default_bar_id'),
	notes: text('notes'),
	// Catalog metadata. libraryId links rows installed from the bundled exercise library.
	category: text('category'),
	equipmentCategory: text('equipment_category'),
	level: text('level'),
	mechanic: text('mechanic'),
	force: text('force'),
	libraryId: text('library_id').unique(),
	active: integer('active').notNull().default(1),
	createdAt: integer('created_at').notNull(),
	updatedAt: integer('updated_at').notNull()
});

export const exerciseVariants = sqliteTable('exercise_variants', {
	id: text('id').primaryKey(),
	exerciseId: text('exercise_id')
		.notNull()
		.references(() => exercises.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	equipmentId: text('equipment_id'),
	notes: text('notes')
});

export const muscles = sqliteTable('muscles', {
	id: text('id').primaryKey(),
	name: text('name').notNull().unique()
});

export const exerciseMuscles = sqliteTable('exercise_muscles', {
	exerciseId: text('exercise_id')
		.notNull()
		.references(() => exercises.id, { onDelete: 'cascade' }),
	muscleId: text('muscle_id')
		.notNull()
		.references(() => muscles.id, { onDelete: 'cascade' }),
	role: text('role').notNull().default('primary'),
	contribution: real('contribution').notNull().default(1.0)
});

export type Exercise = typeof exercises.$inferSelect;
export type ExerciseVariant = typeof exerciseVariants.$inferSelect;
export type Muscle = typeof muscles.$inferSelect;
