import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const directory = mkdtempSync(join(tmpdir(), 'ascend-schedule-'));
let plans: typeof import('$lib/server/training/plans');
let schedule: typeof import('$lib/server/training/service');
let workouts: typeof import('./service');

// Local dates: Saturday 26 Sep 2026 is a training day, Monday 28 Sep is not.
const SATURDAY = new Date(2026, 8, 26, 18, 0);
const MONDAY = new Date(2026, 8, 28, 18, 0);

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	plans = await import('$lib/server/training/plans');
	schedule = await import('$lib/server/training/service');
	workouts = await import('./service');
});

afterEach(() => vi.useRealTimers());
afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe('weekly schedule on Today', () => {
	it('shows the day mapped to today and a rest day with the next session otherwise', async () => {
		const plan = await plans.createPlan({
			name: 'Month 1',
			dayCount: 4,
			activate: true,
			coachNotes: null
		});
		const days = (await plans.getPlanEditor(plan.id))!.days;
		await schedule.saveActivePlanSchedule({
			scheduleMode: 'weekly',
			slots: [6, 0, 2, 3].map((weekday, index) => ({ planDayId: days[index].id, weekday }))
		});

		vi.useFakeTimers({ toFake: ['Date'], now: SATURDAY });
		const saturday = await workouts.resolveToday();
		vi.setSystemTime(MONDAY);
		const monday = await workouts.resolveToday();

		expect(saturday.nextDay?.name).toBe('Day 1');
		expect(saturday.restDay).toBeNull();
		expect(monday.nextDay).toBeNull();
		expect(monday.restDay).toMatchObject({ name: 'Day 3', weekday: 2, daysAway: 1 });
	});

	it('only starts a workout on a rest day when a day is chosen', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: MONDAY });
		const plan = (await plans.listPlanSummaries())[0];
		const day3 = (await plans.getPlanEditor(plan.id))!.days[2];

		await expect(workouts.startWorkout()).rejects.toThrow(/rest day/);
		const session = await workouts.startWorkout(day3.id);

		expect(session.trainingPlanDayId).toBe(day3.id);
	});
});
