import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const foods = sqliteTable('foods', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	brand: text('brand'),
	servingDescription: text('serving_description'),
	kcalPer100g: integer('kcal_per_100g').notNull().default(0),
	proteinPer100gX10: integer('protein_per_100g_x10').notNull().default(0),
	carbsPer100gX10: integer('carbs_per_100g_x10').notNull().default(0),
	fatPer100gX10: integer('fat_per_100g_x10').notNull().default(0),
	notes: text('notes')
});

export const nutritionEntries = sqliteTable('nutrition_entries', {
	id: text('id').primaryKey(),
	consumedAt: integer('consumed_at').notNull(),
	foodId: text('food_id'),
	amountG: integer('amount_g'),
	calories: integer('calories').notNull(),
	proteinX10: integer('protein_x10').notNull().default(0),
	carbsX10: integer('carbs_x10').notNull().default(0),
	fatX10: integer('fat_x10').notNull().default(0),
	waterMl: integer('water_ml'),
	meal: text('meal'),
	notes: text('notes')
});

export const nutritionTargets = sqliteTable('nutrition_targets', {
	id: text('id').primaryKey(),
	startsAt: integer('starts_at').notNull(),
	endsAt: integer('ends_at'),
	calories: integer('calories'),
	proteinX10: integer('protein_x10'),
	carbsX10: integer('carbs_x10'),
	fatX10: integer('fat_x10'),
	waterMl: integer('water_ml')
});

export const savedMeals = sqliteTable('saved_meals', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	createdAt: integer('created_at').notNull()
});

export const savedMealItems = sqliteTable('saved_meal_items', {
	id: text('id').primaryKey(),
	savedMealId: text('saved_meal_id')
		.notNull()
		.references(() => savedMeals.id, { onDelete: 'cascade' }),
	foodId: text('food_id'),
	amountG: integer('amount_g').notNull(),
	notes: text('notes')
});

export type Food = typeof foods.$inferSelect;
export type NutritionEntry = typeof nutritionEntries.$inferSelect;
