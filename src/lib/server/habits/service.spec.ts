import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import Database from 'better-sqlite3';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { defaults, saveHabitSchema, sources } from '$lib/schemas/habits';
import { habitStats } from '$lib/domain/habits';

const directory = mkdtempSync(join(tmpdir(), 'ascend-habits-'));
let service: typeof import('./service');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	service = await import('./service');
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

const timeZone = 'America/New_York';
const input = { name: 'Stretch', weekdays: '135', archived: false, timeZone };

it('can correct an avoidance check-in in either direction without double counting', async () => {
	const now = Date.parse('2026-03-16T12:00Z');
	const { id } = await service.saveHabit(
		{ ...input, name: 'Avoid scrolling', config: { ...defaults, kind: 'avoid' } },
		now
	);
	const check = { id, timeZone, day: '2026-03-16', done: true };
	await service.checkHabit(check, now);
	await service.checkHabit({ ...check, done: false, entry: { slips: 2, trigger: 'Bored' } }, now);
	const find = async () => (await service.listHabits()).find((h) => h.id === id)!;
	expect((await find()).checkins).toEqual([]);
	expect((await find()).entries?.[check.day]).toEqual({ slips: 2, trigger: 'Bored' });
	await service.checkHabit(check, now);
	expect((await find()).checkins).toEqual([check.day]);
	expect((await find()).entries).toBeUndefined();
});

it('tracks avoidance every day even if a client supplies a weekday selection', async () => {
	const now = Date.parse('2026-03-16T12:00Z');
	const { id } = await service.saveHabit({ ...input, config: { ...defaults, kind: 'avoid' } }, now);
	await service.checkHabit({ id, timeZone, day: '2026-03-17', done: true }, now + 86400000);
	const habit = (await service.listHabits()).find((h) => h.id === id)!;
	expect(habit.schedules[0].weekdays).toBe('1234560');
	const stats = habitStats(habit, '2026-03-22');
	expect(stats.due).toBe(true);
	expect(stats.cleanDays).toBe(1);
	expect(stats.unlogged).toBe(5);
});

it('upgrades limited avoidance schedules without changing past dates or later build habits', () => {
	const db = new Database(':memory:');
	try {
		for (const tag of ['0010_habits', '0011_habit_routines'])
			db.exec(readFileSync('drizzle/' + tag + '.sql', 'utf8'));
		db.exec(`
			INSERT INTO habits (id, name) VALUES ('a','Smoking'), ('b','Walk'), ('c','Scrolling');
			INSERT INTO habit_schedules (habit_id, starts_on, weekdays, config) VALUES
				('a','2020-01-01','13','{"kind":"avoid"}'),
				('b','2020-01-01','13','{"kind":"avoid"}'),
				('b','2020-02-01','25','{"kind":"check"}'),
				('c',date('now','localtime'),'6','{"kind":"avoid"}');
		`);
		db.exec(readFileSync('drizzle/0012_daily_avoidance.sql', 'utf8'));
		const rows = db
			.prepare('SELECT weekdays FROM habit_schedules ORDER BY habit_id, starts_on')
			.pluck()
			.all();
		expect(rows).toEqual(['13', '1234560', '13', '25', '1234560']);
	} finally {
		db.close();
	}
});

it('validates names, weekdays and time zones', () => {
	for (const change of [
		{ name: ' ' },
		{ weekdays: '' },
		{ weekdays: '77' },
		{ weekdays: '11' },
		{ timeZone: 'invalid' }
	]) {
		expect(saveHabitSchema.safeParse({ ...input, ...change }).success).toBe(false);
	}
});

it('saves one check-in per scheduled local day and protects earlier schedules', async () => {
	const now = Date.parse('2026-03-10T02:30Z');
	const { id } = await service.saveHabit(input, now);
	const check = { id, day: '2026-03-09', done: true, timeZone };
	await service.checkHabit(check, now);
	await service.checkHabit(check, now);
	await expect(service.checkHabit({ ...check, day: '2026-03-10' }, now)).rejects.toThrow(/today/);
	await expect(service.checkHabit({ ...check, day: '2026-03-06' }, now)).rejects.toThrow(
		/scheduled/
	);
	expect((await service.listHabits()).find((h) => h.id === id)?.checkins).toEqual([check.day]);
	const later = Date.parse('2026-03-12T12:00Z');
	await service.saveHabit({ ...input, id, weekdays: '24' }, later);
	await service.saveHabit({ ...input, id, weekdays: '246' }, later);
	await expect(service.checkHabit({ ...check, day: '2026-03-10' }, later)).rejects.toThrow(
		/scheduled/
	);
	await service.checkHabit({ ...check, done: false }, later);
	expect((await service.listHabits()).find((h) => h.id === id)?.checkins).toEqual([]);
	await service.checkHabit(check, later);
	const habit = (await service.listHabits()).find((h) => h.id === id)!;
	expect(habit.schedules.map((s) => s.weekdays)).toEqual(['135', '246']);
	expect(habit.checkins).toEqual([check.day]);
});

it('derives automatic habits from local activity and updates rewards when source data changes', async () => {
	const { db } = await import('$lib/server/db');
	const { bodyWeightEntries, progressPhotos, workoutSessions, nutritionTargets, nutritionEntries } =
		await import('$lib/core/db/schema');
	const { getAchievements } = await import('$lib/core/achievements/service');
	const now = Date.parse('2026-03-17T02:00:00Z');
	const day = '2026-03-16';
	db.insert(bodyWeightEntries).values({ id: 'weigh', measuredAt: now, weightG: 70000 }).run();
	db.insert(progressPhotos)
		.values({ id: 'photo', capturedAt: now, type: 'front', filePath: 'photo.png' })
		.run();
	db.insert(workoutSessions)
		.values({
			id: 'gym',
			startedAt: now - 600000,
			endedAt: now,
			warmupStartedAt: now - 600000,
			warmupEndedAt: now - 480000,
			status: 'completed',
			createdAt: now,
			updatedAt: now
		})
		.run();
	db.insert(nutritionTargets)
		.values({ id: 'goal', startsAt: now - 600000, calories: 2000, proteinX10: 1200 })
		.run();
	db.insert(nutritionEntries)
		.values([
			{ id: 'first', consumedAt: now, calories: 950, proteinX10: 500 },
			{ id: 'second', consumedAt: now, calories: 950, proteinX10: 700 }
		])
		.run();
	const added = await service.saveMany(
		sources.map((source) => ({
			...input,
			name: source,
			config: { ...defaults, kind: 'auto', source }
		})),
		now
	);
	const { histories, activity } = await service.habitData(timeZone);
	const automatic = histories.filter((h) => added.some((a) => a.id === h.id));
	expect(automatic.map((h) => habitStats(h, day, activity).done)).toEqual([
		true,
		true,
		true,
		false,
		true,
		true
	]);
	expect(automatic.every((h) => habitStats(h, '2026-03-17', activity).total === 1)).toBe(true);
	await expect(
		service.checkHabit({ id: added[0].id, day, done: true, timeZone }, now)
	).rejects.toThrow(/original log/);
	const before = await getAchievements(timeZone, now + 86400000);
	db.delete(nutritionEntries).run();
	const after = await getAchievements(timeZone, now + 86400000);
	expect(before.level.xp - after.level.xp).toBeGreaterThanOrEqual(20);
	db.delete(progressPhotos).run();
});

it('round trips a measured habit, its entry and reminders in a full backup', async () => {
	const { exportBackup, importBackup } = await import('$lib/core/backup/service');
	const now = Date.parse('2026-03-16T12:00Z');
	const { id } = await service.saveHabit(
		{ ...input, config: { ...defaults, kind: 'duration', target: 15 } },
		now
	);
	await service.checkHabit(
		{ id, timeZone, day: '2026-03-16', done: true, entry: { value: 12 } },
		now
	);
	await service.saveAlerts({
		timeZone,
		enabled: true,
		morning: '07:00',
		evening: '',
		risk: '22:00'
	});
	const backup = await exportBackup();
	await service.checkHabit({ id, timeZone, day: '2026-03-16', done: false }, now);
	await importBackup(backup);
	const found = (await service.listHabits()).find((h) => h.id === id)!;
	expect(habitStats(found, '2026-03-16').status('2026-03-16')).toBe('partial');
	expect(service.readAlerts(timeZone).morning).toBe('07:00');
});
