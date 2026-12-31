import { and, desc, eq, lte, max } from 'drizzle-orm';
import {
	habitCheckins,
	habits,
	habitSchedules,
	habitPreferences,
	bodyWeightEntries,
	progressPhotos,
	workoutSessions,
	nutritionEntries,
	nutritionTargets
} from '$lib/core/db/schema';
import { UserError } from '$lib/core/errors';
import { db } from '$lib/core/runtime';
import {
	dayFormatter,
	habitStats,
	isScheduled,
	localDay,
	type ActivityLog,
	type HabitHistory
} from '$lib/domain/habits';
import {
	defaults,
	habitConfig,
	usesWeekdays,
	habitEntry,
	habitAlerts,
	type HabitAlerts,
	type checkHabitSchema,
	type saveHabitSchema,
	type pauseHabits
} from '$lib/schemas/habits';

export async function listHabits() {
	const histories = new Map<string, HabitHistory>();
	for (const { id, name } of db.select().from(habits).orderBy(habits.position).all())
		histories.set(id, { id, name, schedules: [], checkins: [] });
	for (const { habitId, config, ...schedule } of db
		.select()
		.from(habitSchedules)
		.orderBy(habitSchedules.startsOn)
		.all()) {
		histories
			.get(habitId)
			?.schedules.push(
				config ? { ...schedule, config: habitConfig.parse(JSON.parse(config)) } : schedule
			);
	}
	for (const { habitId, day, entry } of db.select().from(habitCheckins).all()) {
		const h = histories.get(habitId);
		if (!h) continue;
		if (entry) (h.entries ??= {})[day] = habitEntry.parse(JSON.parse(entry));
		else h.checkins.push(day);
	}
	return [...histories.values()].filter((h) => h.schedules.length);
}

export function readActivity(zone: string) {
	const fmt = dayFormatter(zone);
	const days: ActivityLog = {};
	const at = (time: number) => (days[fmt.format(time)] ??= {});
	for (const row of db.select({ time: bodyWeightEntries.measuredAt }).from(bodyWeightEntries).all())
		at(row.time).weight = 1;
	for (const row of db.select({ time: progressPhotos.capturedAt }).from(progressPhotos).all())
		at(row.time).photo = 1;
	for (const row of db
		.select({
			time: workoutSessions.endedAt,
			start: workoutSessions.warmupStartedAt,
			end: workoutSessions.warmupEndedAt,
			status: workoutSessions.status
		})
		.from(workoutSessions)
		.all()) {
		if (row.time && row.status === 'completed') at(row.time).workout = 1;
		if (row.start && row.end && row.status !== 'abandoned') at(row.end).warmup = 1;
	}
	const targets = db.select().from(nutritionTargets).orderBy(desc(nutritionTargets.startsAt)).all();
	for (const row of db
		.select({
			time: nutritionEntries.consumedAt,
			protein: nutritionEntries.proteinX10,
			kcal: nutritionEntries.calories
		})
		.from(nutritionEntries)
		.all()) {
		const a = at(row.time);
		a.protein = (Math.round((a.protein ?? 0) * 10) + row.protein) / 10;
		a.calories = (a.calories ?? 0) + row.kcal;
	}
	for (const [day, a] of Object.entries(days)) {
		const target = targets.find(
			(t) => fmt.format(t.startsAt) <= day && (!t.endsAt || fmt.format(t.endsAt) >= day)
		);
		if (target) {
			a.proteinTarget = (target.proteinX10 ?? 0) / 10;
			a.calorieTarget = target.calories ?? 0;
		}
	}
	return days;
}
export function readAlerts(zone: string): HabitAlerts {
	const row = db.select().from(habitPreferences).where(eq(habitPreferences.id, 'alerts')).get();
	return row
		? habitAlerts.parse(JSON.parse(row.settings))
		: { enabled: false, timeZone: zone, morning: '08:00', evening: '19:00', risk: '21:00' };
}
export async function saveAlerts(input: HabitAlerts) {
	const settings = JSON.stringify(input);
	db.insert(habitPreferences)
		.values({ id: 'alerts', settings })
		.onConflictDoUpdate({ target: habitPreferences.id, set: { settings } })
		.run();
	return input;
}
export async function habitData(zone: string) {
	const histories = await listHabits();
	return {
		histories,
		activity: histories.length ? readActivity(zone) : {},
		alerts: readAlerts(zone)
	};
}
type Save = typeof saveHabitSchema._output;
export async function saveMany(inputs: Save[], now = Date.now()) {
	return db.transaction((tx) => {
		let position =
			tx
				.select({ n: max(habits.position) })
				.from(habits)
				.get()?.n ?? 0;
		return inputs.map((input) => {
			const id = input.id ?? crypto.randomUUID(),
				startsOn = localDay(input.timeZone, now);
			if (input.id) {
				if (!tx.select().from(habits).where(eq(habits.id, id)).get())
					throw new UserError('Habit not found.');
				tx.update(habits).set({ name: input.name }).where(eq(habits.id, id)).run();
			} else tx.insert(habits).values({ id, name: input.name, position: ++position }).run();
			const config = input.config;
			const changes = {
				weekdays: usesWeekdays(config?.kind) ? input.weekdays : '1234560',
				archived: Number(input.archived),
				config: config
					? JSON.stringify({ ...config, challengeStart: config.challengeStart ?? startsOn })
					: null
			};
			tx.insert(habitSchedules)
				.values({ habitId: id, startsOn, ...changes })
				.onConflictDoUpdate({
					target: [habitSchedules.habitId, habitSchedules.startsOn],
					set: changes
				})
				.run();
			return { id };
		});
	});
}
export async function saveHabit(input: Save, now = Date.now()) {
	return (await saveMany([input], now))[0];
}
export async function orderHabits(ids: string[]) {
	db.transaction((tx) =>
		ids.forEach((id, position) =>
			tx.update(habits).set({ position }).where(eq(habits.id, id)).run()
		)
	);
	return ids;
}
export async function vacation({ ids, until, timeZone }: typeof pauseHabits._output) {
	const today = localDay(timeZone);
	if (until && until < today) throw new UserError('Choose today or a later date.');
	const rows = await listHabits();
	return saveMany(
		rows
			.filter((h) => ids.includes(h.id))
			.map((h) => {
				const s = h.schedules.at(-1)!;
				return {
					id: h.id,
					name: h.name,
					weekdays: s.weekdays,
					archived: !!s.archived,
					timeZone,
					config: { ...(s.config ?? defaults), vacationUntil: until }
				};
			})
	);
}
export async function checkHabit(input: typeof checkHabitSchema._output, now = Date.now()) {
	const { id, day, done, entry } = input,
		today = localDay(input.timeZone, now);
	if (day > today) throw new UserError('You can only log today or earlier.');
	if (done || entry) {
		const s = db
			.select()
			.from(habitSchedules)
			.where(and(eq(habitSchedules.habitId, id), lte(habitSchedules.startsOn, day)))
			.orderBy(desc(habitSchedules.startsOn))
			.limit(1)
			.get();
		const rule = s && {
			...s,
			config: s.config ? habitConfig.parse(JSON.parse(s.config)) : defaults
		};
		if (!rule || !isScheduled(rule, day))
			throw new UserError('This habit was not scheduled that day.');
		const c = rule.config;
		if (
			entry?.slips &&
			(c.kind !== 'avoid' || entry.reason || entry.items || entry.value !== undefined)
		)
			throw new UserError('Record slips only on avoidance habits.');
		if (entry?.trigger && !entry.slips) throw new UserError('Enter the number of slips first.');
		if (!entry?.reason) {
			if (c.kind === 'counter' && !Number.isInteger(entry?.value))
				throw new UserError('Enter a whole number.');
			if (c.kind === 'auto') throw new UserError('Update the original log for automatic habits.');
			if (
				['quantity', 'counter', 'duration', 'range'].includes(c.kind) &&
				entry?.value === undefined
			)
				throw new UserError('Enter your progress.');
			if (c.kind === 'checklist' && !entry?.items) throw new UserError('Select checklist items.');
		}
		if (entry?.reason === 'Freeze') {
			const h = (await listHabits()).find((h) => h.id === id)!;
			const before = habitStats(h, day, readActivity(input.timeZone));
			if (!before.freezes || before.done)
				throw new UserError('Earn a freeze with seven check-ins first.');
		}
		const stored = entry ? JSON.stringify(entry) : null;
		db.insert(habitCheckins)
			.values({ habitId: id, day, entry: stored })
			.onConflictDoUpdate({
				target: [habitCheckins.habitId, habitCheckins.day],
				set: { entry: stored }
			})
			.run();
	} else
		db.delete(habitCheckins)
			.where(and(eq(habitCheckins.habitId, id), eq(habitCheckins.day, day)))
			.run();
	return { id, day, done };
}
