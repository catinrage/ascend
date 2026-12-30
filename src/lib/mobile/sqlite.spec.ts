import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getAchievements } from '$lib/core/achievements/service';
import { makeAutomaticBackup, readAutomaticBackup } from '$lib/core/backup/automatic';
import { exportBackup, importBackup, resetAllData } from '$lib/core/backup/service';
import { listProgressPhotos, saveProgressPhoto } from '$lib/core/body/service';
import { listExerciseSummaries } from '$lib/core/library/service';
import { checkHabit, listHabits, saveHabit } from '$lib/core/habits/service';
import { addPlanExercise, createPlan, getPlanEditor } from '$lib/core/training/plans';
import {
	finishActiveWorkout,
	getWorkoutHistory,
	logWorkoutSet,
	startWorkout
} from '$lib/core/workouts/service';
import { runMobileReadOnlyQuery } from './ai';
import {
	ensureMobileReady,
	persistMobileDatabase,
	resetMobileDatabaseHandleForTests
} from './sqlite';
import { clearMobileStorageForTests } from './storage';

const BENCH_PRESS = '43c1b8eb-5e52-53ab-85fe-a67004330d45';
const PLANK = '96aab32c-f313-5674-9af4-7384a124100f';
const PNG_1X1 =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('mobile sql.js runtime', () => {
	beforeAll(async () => {
		await clearMobileStorageForTests();
		resetMobileDatabaseHandleForTests();
		await ensureMobileReady();
	});

	afterAll(async () => {
		resetMobileDatabaseHandleForTests();
		await clearMobileStorageForTests();
	});

	it('applies bundled Drizzle migrations and installs the exercise library', () => {
		const summaries = listExerciseSummaries();
		expect(summaries.length).toBeGreaterThan(800);
		expect(summaries.some((exercise) => exercise.id === BENCH_PRESS)).toBe(true);
		expect(summaries.some((exercise) => exercise.id === PLANK)).toBe(true);
	});

	it('runs plans, workouts, unilateral/timed sets, photos, backups, persistence, and AI read-only SQL', async () => {
		const plan = await createPlan({
			name: 'Phone Strength',
			dayCount: 1,
			activate: true,
			coachNotes: null
		});
		const day = (await getPlanEditor(plan.id))!.days[0];
		await addPlanExercise({
			planDayId: day.id,
			exerciseId: BENCH_PRESS,
			setCount: 2,
			restSeconds: 90,
			minReps: 6,
			maxReps: 8,
			durationSeconds: null,
			targetRir: 2,
			notes: null
		});
		await addPlanExercise({
			planDayId: day.id,
			exerciseId: PLANK,
			setCount: 1,
			restSeconds: 60,
			minReps: null,
			maxReps: null,
			durationSeconds: 45,
			targetRir: null,
			notes: null
		});

		const session = await startWorkout({ planDayId: day.id });
		const { getActiveWorkoutDetail } = await import('$lib/core/workouts/service');
		const detail = await getActiveWorkoutDetail();
		expect(detail).not.toBeNull();
		const benchEntry = detail!.exercises.find((item) => item.exerciseId === BENCH_PRESS)!;
		const plankEntry = detail!.exercises.find((item) => item.exerciseId === PLANK)!;

		await logWorkoutSet({
			id: crypto.randomUUID(),
			sessionExerciseId: benchEntry.id,
			reps: 8,
			durationSeconds: null,
			bouts: null,
			sides: null,
			displayWeightG: 60_000,
			type: 'working',
			rir: 2,
			rpeX10: null,
			notes: null,
			barId: null,
			platesPerSideG: null
		});
		await logWorkoutSet({
			id: crypto.randomUUID(),
			sessionExerciseId: benchEntry.id,
			reps: 8,
			durationSeconds: null,
			bouts: null,
			sides: {
				left: { weightG: 20_000, reps: 8, durationSeconds: null },
				right: { weightG: 20_000, reps: 7, durationSeconds: null }
			},
			displayWeightG: 20_000,
			type: 'working',
			rir: null,
			rpeX10: null,
			notes: null,
			barId: null,
			platesPerSideG: null
		});
		await logWorkoutSet({
			id: crypto.randomUUID(),
			sessionExerciseId: plankEntry.id,
			reps: null,
			durationSeconds: 45,
			bouts: null,
			sides: null,
			displayWeightG: 0,
			type: 'working',
			rir: null,
			rpeX10: null,
			notes: null,
			barId: null,
			platesPerSideG: null
		});

		await finishActiveWorkout({
			sessionId: session.id,
			energyAfter: 4,
			difficulty: 3,
			painLevel: 'none',
			bodyWeightG: 80_000,
			satisfaction: 5,
			reflection: 'Great session offline'
		});

		const rewards = await getAchievements('UTC');
		expect(rewards.level.xp).toBeGreaterThan(0);

		await saveProgressPhoto({
			type: 'front',
			dataUrl: PNG_1X1,
			bodyWeightG: 80_000,
			notes: null,
			capturedAt: Date.now()
		});
		const photos = await listProgressPhotos();
		expect(photos).toHaveLength(1);
		expect(photos[0].src).toBeTruthy();

		const autoBackup = await makeAutomaticBackup(new Date('2026-12-19T12:00:00Z'));
		expect(autoBackup?.name).toBe('ascend-backup-2026-12-19.json');
		expect(await readAutomaticBackup(autoBackup!.name)).toContain('Phone Strength');

		const now = Date.parse('2026-03-09T12:00Z');
		const { id } = await saveHabit(
			{ name: 'Walk', weekdays: '12345', archived: false, timeZone: 'UTC' },
			now
		);
		await checkHabit({ id, day: '2026-03-09', done: true, timeZone: 'UTC' }, now);
		const exported = await exportBackup();
		await resetAllData();
		expect(await listHabits()).toEqual([]);
		expect(await getWorkoutHistory()).toHaveLength(0);
		await importBackup(exported);
		expect(await getWorkoutHistory()).toHaveLength(1);

		await persistMobileDatabase();
		resetMobileDatabaseHandleForTests();
		await ensureMobileReady();
		const reloadedHistory = await getWorkoutHistory();
		expect(await listHabits()).toEqual([
			{
				id,
				name: 'Walk',
				schedules: [{ startsOn: '2026-03-09', weekdays: '12345', archived: 0 }],
				checkins: ['2026-03-09']
			}
		]);
		expect(reloadedHistory).toHaveLength(1);
		expect(reloadedHistory[0].setCount).toBe(3);

		const selectResult = runMobileReadOnlyQuery(
			"SELECT name, load_type FROM exercises WHERE name = 'Dumbbell Bench Press'"
		);
		expect(selectResult.rows).toEqual([
			{ name: 'Dumbbell Bench Press', load_type: 'dumbbell_per_hand' }
		]);
		expect(() => runMobileReadOnlyQuery('SELECT * FROM ai_settings')).toThrow(/not available/i);
		expect(() => runMobileReadOnlyQuery("DELETE FROM exercises WHERE id = 'x'")).toThrow(
			/read-only/i
		);
	});
});
