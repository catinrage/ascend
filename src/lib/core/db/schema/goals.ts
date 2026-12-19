import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const goals = sqliteTable('goals', {
	id: text('id').primaryKey(),
	type: text('type').notNull(),
	name: text('name').notNull(),
	exerciseId: text('exercise_id'),
	measurementType: text('measurement_type'),
	startValue: integer('start_value'),
	targetValue: integer('target_value').notNull(),
	unit: text('unit').notNull().default('kg'),
	startsAt: integer('starts_at'),
	targetAt: integer('target_at'),
	completedAt: integer('completed_at'),
	status: text('status').notNull().default('active'),
	notes: text('notes')
});

export type Goal = typeof goals.$inferSelect;
