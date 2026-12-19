import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const bodyWeightEntries = sqliteTable('body_weight_entries', {
	id: text('id').primaryKey(),
	measuredAt: integer('measured_at').notNull(),
	weightG: integer('weight_g').notNull(),
	condition: text('condition'),
	notes: text('notes')
});

export const bodyMeasurements = sqliteTable('body_measurements', {
	id: text('id').primaryKey(),
	measuredAt: integer('measured_at').notNull(),
	type: text('type').notNull(),
	customName: text('custom_name'),
	valueMm: integer('value_mm').notNull(),
	notes: text('notes')
});

export const progressPhotos = sqliteTable('progress_photos', {
	id: text('id').primaryKey(),
	capturedAt: integer('captured_at').notNull(),
	type: text('type').notNull().default('front'),
	filePath: text('file_path').notNull(),
	bodyWeightG: integer('body_weight_g'),
	notes: text('notes')
});

export const bodyPhases = sqliteTable('body_phases', {
	id: text('id').primaryKey(),
	phase: text('phase').notNull(),
	startsAt: integer('starts_at').notNull(),
	endsAt: integer('ends_at'),
	startWeightG: integer('start_weight_g'),
	targetWeightG: integer('target_weight_g'),
	notes: text('notes')
});

export type BodyWeightEntry = typeof bodyWeightEntries.$inferSelect;
export type BodyMeasurement = typeof bodyMeasurements.$inferSelect;
