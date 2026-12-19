import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

// Singleton application settings row. id is always 'app'.
// legacyPinHash remains only to read existing local databases created before PIN removal.
export const appSettings = sqliteTable('app_settings', {
	id: text('id').primaryKey(),
	legacyPinHash: text('pin_hash').notNull(),
	weightUnit: text('weight_unit').notNull().default('kg'),
	measurementUnit: text('measurement_unit').notNull().default('metric'),
	timezone: text('timezone').notNull().default('UTC'),
	theme: text('theme').notNull().default('dark'),
	autoLockMinutes: integer('auto_lock_minutes').notNull().default(15),
	autoStartRestTimer: integer('auto_start_rest_timer').notNull().default(1),
	timerSound: integer('timer_sound').notNull().default(1),
	timerVibration: integer('timer_vibration').notNull().default(1),
	wakeLockDuringWorkout: integer('wake_lock_during_workout').notNull().default(1),
	defaultRestSeconds: integer('default_rest_seconds').notNull().default(90),
	// Bundled exercise library release last installed; 0 means never installed.
	exerciseLibraryVersion: integer('exercise_library_version').notNull().default(0),
	createdAt: integer('created_at').notNull(),
	updatedAt: integer('updated_at').notNull()
});

export type AppSettings = typeof appSettings.$inferSelect;
export type NewAppSettings = typeof appSettings.$inferInsert;
