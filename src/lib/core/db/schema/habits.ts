import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const habits = sqliteTable('habits', {
	id: text('id').primaryKey(),
	name: text('name').notNull()
});

// Each schedule applies until the next one, including periods spent in the archive.
export const habitSchedules = sqliteTable(
	'habit_schedules',
	{
		habitId: text('habit_id')
			.notNull()
			.references(() => habits.id, { onDelete: 'cascade' }),
		startsOn: text('starts_on').notNull(),
		weekdays: text('weekdays').notNull(),
		archived: integer('archived').notNull().default(0)
	},
	(table) => [primaryKey({ columns: [table.habitId, table.startsOn] })]
);

export const habitCheckins = sqliteTable(
	'habit_checkins',
	{
		habitId: text('habit_id')
			.notNull()
			.references(() => habits.id, { onDelete: 'cascade' }),
		day: text('day').notNull()
	},
	(table) => [primaryKey({ columns: [table.habitId, table.day] })]
);
