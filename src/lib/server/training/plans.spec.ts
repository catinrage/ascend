import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Library ids are stable (see scripts/build-exercise-library.mjs).
const BENCH_PRESS = '43c1b8eb-5e52-53ab-85fe-a67004330d45';
const PLANK = '96aab32c-f313-5674-9af4-7384a124100f';

const directory = mkdtempSync(join(tmpdir(), 'ascend-plans-'));
let plans: typeof import('./plans');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	plans = await import('./plans');
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

const target = {
	setCount: 4,
	restSeconds: 120,
	minReps: 8,
	maxReps: 10,
	durationSeconds: null,
	targetRir: 2
};
const timed = { ...target, minReps: null, maxReps: null, durationSeconds: 45, targetRir: null };

describe('training plans', () => {
	it("stores a coach's four-day plan with exercises and planned sets", async () => {
		const plan = await plans.createPlan({
			name: 'Month 1',
			dayCount: 4,
			activate: true,
			coachNotes: null
		});
		const editor = await plans.getPlanEditor(plan.id);
		await plans.addPlanExercise({
			planDayId: editor!.days[1].id,
			exerciseId: BENCH_PRESS,
			...target,
			notes: 'Pause on the chest'
		});

		const updated = await plans.getPlanEditor(plan.id);

		expect(updated?.plan.status).toBe('active');
		expect(updated?.days.map((day) => day.name)).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4']);
		expect(updated?.days[1].exercises[0]).toMatchObject({
			name: 'Barbell Bench Press - Medium Grip',
			setCount: 4,
			minReps: 8,
			maxReps: 10,
			restSeconds: 120,
			targetRir: 2,
			notes: 'Pause on the chest',
			primaryMuscles: ['Chest']
		});
	});

	it('edits targets in place and keeps existing planned sets', async () => {
		const plan = await plans.createPlan({
			name: 'Edit me',
			dayCount: 1,
			activate: false,
			coachNotes: null
		});
		const day = (await plans.getPlanEditor(plan.id))!.days[0];
		const planned = await plans.addPlanExercise({
			planDayId: day.id,
			exerciseId: BENCH_PRESS,
			...target,
			notes: null
		});

		await plans.updatePlannedExercise({
			id: planned.id,
			...target,
			setCount: 3,
			minReps: 5,
			maxReps: 5,
			notes: 'Heavy'
		});
		const shrunk = (await plans.getPlanEditor(plan.id))!.days[0].exercises[0];
		await plans.updatePlannedExercise({ id: planned.id, ...target, setCount: 5, notes: null });
		const grown = (await plans.getPlanEditor(plan.id))!.days[0].exercises[0];

		expect(shrunk).toMatchObject({ setCount: 3, minReps: 5, maxReps: 5, notes: 'Heavy' });
		expect(grown).toMatchObject({ setCount: 5, minReps: 8, maxReps: 10 });
	});

	it('prepares next month as a draft copy without touching the active plan', async () => {
		const active = (await plans.listPlanSummaries()).find((item) => item.status === 'active')!;

		const copy = await plans.duplicatePlan({ id: active.id, name: 'Month 2' });
		const summaries = await plans.listPlanSummaries();
		const copied = await plans.getPlanEditor(copy.id);

		expect(summaries.filter((item) => item.status === 'active').map((item) => item.name)).toEqual([
			'Month 1'
		]);
		expect(copied?.plan).toMatchObject({ name: 'Month 2', status: 'draft' });
		expect(copied?.days[1].exercises[0]).toMatchObject({
			setCount: 4,
			notes: 'Pause on the chest'
		});

		await plans.activatePlan(copy.id);
		const after = await plans.listPlanSummaries();
		expect(after.find((item) => item.name === 'Month 1')?.status).toBe('archived');
		expect(after.find((item) => item.name === 'Month 2')?.status).toBe('active');
	});

	it('keeps archived plans read-only', async () => {
		const archived = (await plans.listPlanSummaries()).find((item) => item.name === 'Month 1')!;

		await expect(plans.addPlanDay({ planId: archived.id })).rejects.toThrow(/read-only/);
	});

	it('prescribes timed exercises as sets × duration', async () => {
		const plan = await plans.createPlan({
			name: 'Core',
			dayCount: 1,
			activate: false,
			coachNotes: null
		});
		const day = (await plans.getPlanEditor(plan.id))!.days[0];

		const planned = await plans.addPlanExercise({
			planDayId: day.id,
			exerciseId: PLANK,
			...timed,
			setCount: 3,
			notes: null
		});
		const added = (await plans.getPlanEditor(plan.id))!.days[0].exercises[0];
		await plans.updatePlannedExercise({
			id: planned.id,
			...timed,
			setCount: 4,
			durationSeconds: 60,
			notes: null
		});
		const updated = (await plans.getPlanEditor(plan.id))!.days[0].exercises[0];

		expect(added).toMatchObject({
			name: 'Plank',
			measure: 'duration',
			setCount: 3,
			minReps: null,
			maxReps: null,
			durationSeconds: 45
		});
		expect(updated).toMatchObject({ setCount: 4, durationSeconds: 60 });
	});

	it('rejects reps for a timed exercise and a duration for a rep exercise', async () => {
		const plan = await plans.createPlan({
			name: 'Mixed',
			dayCount: 1,
			activate: false,
			coachNotes: null
		});
		const day = (await plans.getPlanEditor(plan.id))!.days[0];

		await expect(
			plans.addPlanExercise({ planDayId: day.id, exerciseId: PLANK, ...target, notes: null })
		).rejects.toThrow(/timed/);
		await expect(
			plans.addPlanExercise({ planDayId: day.id, exerciseId: BENCH_PRESS, ...timed, notes: null })
		).rejects.toThrow(/reps/);
	});
});

describe('supersets', () => {
	it('pairs an exercise with the next one and breaks up a lone leftover', async () => {
		const plan = await plans.createPlan({
			name: 'Supersets',
			dayCount: 1,
			activate: false,
			coachNotes: null
		});
		const dayId = (await plans.getPlanEditor(plan.id))!.days[0].id;
		const bench = await plans.addPlanExercise({
			planDayId: dayId,
			exerciseId: BENCH_PRESS,
			...target,
			notes: null
		});
		const plank = await plans.addPlanExercise({
			planDayId: dayId,
			exerciseId: PLANK,
			...timed,
			notes: null
		});
		const groups = async () =>
			(await plans.getPlanEditor(plan.id))!.days[0].exercises.map((item) => item.supersetGroup);

		await expect(plans.linkSuperset({ id: plank.id, linked: true })).rejects.toThrow(/another/);
		await plans.linkSuperset({ id: bench.id, linked: true });
		const [first, second] = await groups();
		expect(first).not.toBeNull();
		expect(second).toBe(first);

		await plans.linkSuperset({ id: bench.id, linked: false });
		expect(await groups()).toEqual([null, null]);

		await plans.linkSuperset({ id: bench.id, linked: true });
		await plans.removePlannedExercise(bench.id);
		expect(await groups()).toEqual([null]);
	});
});
