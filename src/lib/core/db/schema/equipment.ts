import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const equipment = sqliteTable('equipment', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	type: text('type').notNull().default('other'),
	baseWeightG: integer('base_weight_g').notNull().default(0),
	gymLabel: text('gym_label'),
	notes: text('notes'),
	active: integer('active').notNull().default(1)
});

export const bars = sqliteTable('bars', {
	id: text('id').primaryKey(),
	equipmentId: text('equipment_id').references(() => equipment.id, { onDelete: 'set null' }),
	name: text('name').notNull(),
	weightG: integer('weight_g').notNull(),
	notes: text('notes'),
	active: integer('active').notNull().default(1)
});

export const plateInventory = sqliteTable('plate_inventory', {
	id: text('id').primaryKey(),
	weightG: integer('weight_g').notNull().unique(),
	availableCount: integer('available_count').notNull().default(2),
	active: integer('active').notNull().default(1)
});

export type Equipment = typeof equipment.$inferSelect;
export type Bar = typeof bars.$inferSelect;
export type PlateInventory = typeof plateInventory.$inferSelect;
