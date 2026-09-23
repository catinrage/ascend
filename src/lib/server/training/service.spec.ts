import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Library ids are stable (see scripts/build-exercise-library.mjs).
const BENCH_PRESS = '43c1b8eb-5e52-53ab-85fe-a67004330d45';

const directory = mkdtempSync(join(tmpdir(), 'ascend-training-'));
let service: typeof import('./service');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	service = await import('./service');
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe('training plan service', () => {
	it("stores a coach's multi-day plan with its exercises and planned sets", async () => {
		const { plan } = await service.createActivePlan({ name: 'Month 1', dayName: 'Day 1' });
		const dayTwo = await service.addActivePlanDay({ name: 'Day 2' });
		await service.addPlanExercise({
			planDayId: dayTwo.id,
			exerciseId: BENCH_PRESS,
			setCount: 4,
			restSeconds: 120,
			minReps: 8,
			maxReps: 10,
			targetRir: 2,
			notes: 'Pause on the chest'
		});

		const builder = await service.getActivePlanBuilder();

		expect(builder?.plan.id).toBe(plan.id);
		expect(builder?.days.map((day) => day.name)).toEqual(['Day 1', 'Day 2']);
		const [exercise] = builder!.days[1].exercises;
		expect(exercise).toMatchObject({ restSeconds: 120, setCount: 4, notes: 'Pause on the chest' });
		expect(exercise.sets.map((set) => [set.minReps, set.maxReps])).toEqual([
			[8, 10],
			[8, 10],
			[8, 10],
			[8, 10]
		]);
	});

	it('keeps exactly one active plan when a new plan starts', async () => {
		await service.createActivePlan({ name: 'Month 2', dayName: 'Day 1' });

		const plans = await service.listPlans();

		expect(plans.filter((item) => item.status === 'active').map((item) => item.name)).toEqual([
			'Month 2'
		]);
	});
});
