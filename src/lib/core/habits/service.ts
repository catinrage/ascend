import { and, desc, eq, lte } from 'drizzle-orm';
import { habitCheckins, habits, habitSchedules } from '$lib/core/db/schema';
import { UserError } from '$lib/core/errors';
import { db } from '$lib/core/runtime';
import { isScheduled, localDay, type HabitHistory } from '$lib/domain/habits';
import type { checkHabitSchema, saveHabitSchema } from '$lib/schemas/habits';

export async function listHabits() {
	const histories = new Map<string, HabitHistory>();
	for (const habit of db.select().from(habits).all()) {
		histories.set(habit.id, { ...habit, schedules: [], checkins: [] });
	}
	for (const { habitId, ...schedule } of db
		.select()
		.from(habitSchedules)
		.orderBy(habitSchedules.startsOn)
		.all()) {
		histories.get(habitId)?.schedules.push(schedule);
	}
	for (const { habitId, day } of db.select().from(habitCheckins).all()) {
		histories.get(habitId)?.checkins.push(day);
	}
	return [...histories.values()].filter((habit) => habit.schedules.length);
}

export async function saveHabit(input: typeof saveHabitSchema._output, now = Date.now()) {
	const id = input.id ?? crypto.randomUUID();
	const startsOn = localDay(input.timeZone, now);
	const changes = { weekdays: input.weekdays, archived: Number(input.archived) };
	db.transaction((tx) => {
		if (input.id) {
			if (!tx.select().from(habits).where(eq(habits.id, id)).get())
				throw new UserError('Habit not found.');
			tx.update(habits).set({ name: input.name }).where(eq(habits.id, id)).run();
		} else {
			tx.insert(habits).values({ id, name: input.name }).run();
		}
		tx.insert(habitSchedules)
			.values({ habitId: id, startsOn, ...changes })
			.onConflictDoUpdate({
				target: [habitSchedules.habitId, habitSchedules.startsOn],
				set: changes
			})
			.run();
	});
	return { id };
}

export async function checkHabit(input: typeof checkHabitSchema._output, now = Date.now()) {
	const { id, day, done } = input;
	if (day > localDay(input.timeZone, now))
		throw new UserError('You can only log today or earlier.');
	if (done) {
		const schedule = db
			.select()
			.from(habitSchedules)
			.where(and(eq(habitSchedules.habitId, id), lte(habitSchedules.startsOn, day)))
			.orderBy(desc(habitSchedules.startsOn))
			.limit(1)
			.get();
		if (!isScheduled(schedule, day)) throw new UserError('This habit was not scheduled that day.');
		db.insert(habitCheckins).values({ habitId: id, day }).onConflictDoNothing().run();
	} else {
		db.delete(habitCheckins)
			.where(and(eq(habitCheckins.habitId, id), eq(habitCheckins.day, day)))
			.run();
	}
	return { id, day, done };
}
