import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { saveHabitSchema } from '$lib/schemas/habits';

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
	expect((await service.listHabits())[0].checkins).toEqual([check.day]);
	const later = Date.parse('2026-03-12T12:00Z');
	await service.saveHabit({ ...input, id, weekdays: '24' }, later);
	await service.saveHabit({ ...input, id, weekdays: '246' }, later);
	await expect(service.checkHabit({ ...check, day: '2026-03-10' }, later)).rejects.toThrow(
		/scheduled/
	);
	await service.checkHabit({ ...check, done: false }, later);
	expect((await service.listHabits())[0].checkins).toEqual([]);
	await service.checkHabit(check, later);
	const [habit] = await service.listHabits();
	expect(habit.schedules.map((s) => s.weekdays)).toEqual(['135', '246']);
	expect(habit.checkins).toEqual([check.day]);
});
