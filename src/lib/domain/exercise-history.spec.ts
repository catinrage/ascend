import { describe, expect, it } from 'vitest';
import {
	analyzeExerciseProgress,
	type ExerciseProgressInput,
	type ProgressSetItem
} from './exercise-history';

function makeSet(overrides: Partial<ProgressSetItem> & { id: string }): ProgressSetItem {
	return {
		position: 0,
		type: 'working',
		reps: 8,
		durationSeconds: null,
		bouts: null,
		displayWeightG: 60_000,
		rir: 2,
		rpeX10: null,
		notes: null,
		plateConfigurationJson: null,
		estimated1rmG: 76_000,
		sides: null,
		...overrides
	};
}

function makeInput(
	exerciseOverrides: Partial<ExerciseProgressInput['exercise']>,
	sessions: ExerciseProgressInput['sessions']
): ExerciseProgressInput {
	return {
		exercise: {
			id: 'ex-1',
			name: 'Bench Press',
			loadType: 'barbell',
			measure: 'reps',
			unilateral: false,
			category: 'strength',
			equipmentCategory: 'barbell',
			primaryMuscles: ['Chest'],
			...exerciseOverrides
		},
		sessions
	};
}

describe('analyzeExerciseProgress', () => {
	it('analyzes loaded sessions chronologically with PRs, deltas, highlights, and rolling trend', () => {
		const day = 86_400_000;
		const base = Date.UTC(2026, 10, 1);

		// Provided newest-first as returned by getExerciseProgress.
		const result = analyzeExerciseProgress(
			makeInput({}, [
				{
					id: 's4',
					kind: 'gym',
					startedAt: base + 9 * day,
					endedAt: base + 9 * day + 3600_000,
					name: 'Push D',
					sets: [
						makeSet({
							id: 's4-w',
							type: 'warmup',
							displayWeightG: 40_000,
							reps: 10,
							estimated1rmG: 53_333
						}),
						makeSet({
							id: 's4-1',
							position: 1,
							displayWeightG: 70_000,
							reps: 8,
							estimated1rmG: 88_667
						}),
						makeSet({
							id: 's4-2',
							position: 2,
							displayWeightG: 70_000,
							reps: 7,
							estimated1rmG: 86_333
						})
					]
				},
				{
					id: 's3',
					kind: 'gym',
					startedAt: base + 6 * day,
					endedAt: null,
					name: 'Push C',
					sets: [
						makeSet({ id: 's3-1', displayWeightG: 65_000, reps: 10, estimated1rmG: 86_667 }),
						makeSet({
							id: 's3-2',
							position: 1,
							displayWeightG: 65_000,
							reps: 9,
							estimated1rmG: 84_500
						})
					]
				},
				{
					id: 's2',
					kind: 'gym',
					startedAt: base + 3 * day,
					endedAt: null,
					name: 'Push B',
					sets: [makeSet({ id: 's2-1', displayWeightG: 65_000, reps: 8, estimated1rmG: 82_333 })]
				},
				{
					id: 's1',
					kind: 'gym',
					startedAt: base,
					endedAt: null,
					name: 'Push A',
					sets: [makeSet({ id: 's1-1', displayWeightG: 60_000, reps: 8, estimated1rmG: 76_000 })]
				}
			])
		);

		expect(result.mode).toBe('loaded');
		expect(result.totalWorkingSets).toBe(6);
		expect(result.totalWarmupSets).toBe(1);
		expect(result.sessions.map((s) => s.id)).toEqual(['s4', 's3', 's2', 's1']);

		// First session has no PRs and no delta.
		expect(result.sessions[3].delta).toBeNull();
		expect(result.sessions[3].recordCount).toBe(0);

		// Session 2 beats weight (+5 kg top).
		expect(result.sessions[2].delta).toEqual({ label: '+5 kg top', positive: true });
		expect(result.sessions[2].sets[0].records.some((r) => r.kind === 'weight')).toBe(true);

		// Session 3 keeps weight equal but increases volume (1235 vs 520 kg).
		expect(result.sessions[1].delta).toEqual({ label: '+715 kg vol', positive: true });
		expect(result.sessions[1].sets[0].records.some((r) => r.kind === 'e1rm')).toBe(true);

		// Session 4 warmup is not numbered as working set; working set 1 sets a weight PR.
		expect(result.sessions[0].warmupSetCount).toBe(1);
		expect(result.sessions[0].workingSetCount).toBe(2);
		expect(result.sessions[0].sets[0].workingNumber).toBeNull();
		expect(result.sessions[0].sets[1].workingNumber).toBe(1);
		expect(result.sessions[0].sets[1].records.some((r) => r.kind === 'weight')).toBe(true);
		expect(result.sessions[0].topSetId).toBe('s4-1');
		expect(result.sessions[0].volumeG).toBe(70_000 * 15);

		expect(result.highlights.map((h) => h.label)).toEqual([
			'Est. 1RM',
			'Heaviest load',
			'Best volume',
			'Logged'
		]);
		expect(result.highlights[1].value).toBe('70.0 kg');
		expect(result.highlights[1].sublabel).toBe('Best reps: 8 reps');

		expect(result.charts.map((c) => c.id)).toEqual(['e1rm', 'top_weight', 'volume', 'reps']);
		// 4 points -> rolling 3-session trend populated.
		expect(result.charts[0].points).toHaveLength(4);
		expect(result.charts[0].points[3].trend).not.toBeNull();
	});

	it('classifies unloaded bodyweight exercises and builds rep charts', () => {
		const result = analyzeExerciseProgress(
			makeInput({ name: 'Push-up', loadType: 'bodyweight', equipmentCategory: 'bodyweight' }, [
				{
					id: 's2',
					kind: 'home',
					startedAt: 2_000_000,
					endedAt: null,
					name: 'Home Workout',
					sets: [
						makeSet({ id: 'a', displayWeightG: 0, reps: 20, estimated1rmG: null }),
						makeSet({ id: 'b', position: 1, displayWeightG: 0, reps: 15, estimated1rmG: null })
					]
				},
				{
					id: 's1',
					kind: 'home',
					startedAt: 1_000_000,
					endedAt: null,
					name: 'Home Workout',
					sets: [makeSet({ id: 'c', displayWeightG: 0, reps: 16, estimated1rmG: null })]
				}
			])
		);

		expect(result.mode).toBe('unloaded');
		expect(result.unloaded).toBe(true);
		expect(result.sessions[0].delta).toEqual({ label: '+4 reps best', positive: true });
		expect(result.sessions[0].sets[0].records.some((r) => r.kind === 'reps')).toBe(true);
		expect(result.highlights[0]).toEqual({
			label: 'Best set',
			value: '20 reps',
			sublabel: 'Most unbroken reps'
		});
		expect(result.highlights[2].value).toBe('51');
		expect(result.charts.map((c) => c.id)).toEqual(['best_reps', 'reps']);
	});

	it('treats lower assistance as positive progress on assisted machines', () => {
		const result = analyzeExerciseProgress(
			makeInput({ name: 'Assisted Pull-Up', loadType: 'bodyweight_assisted' }, [
				{
					id: 's2',
					kind: 'gym',
					startedAt: 2_000_000,
					endedAt: null,
					name: 'Pull',
					sets: [makeSet({ id: 'b', displayWeightG: 15_000, reps: 8, estimated1rmG: null })]
				},
				{
					id: 's1',
					kind: 'gym',
					startedAt: 1_000_000,
					endedAt: null,
					name: 'Pull',
					sets: [makeSet({ id: 'a', displayWeightG: 20_000, reps: 8, estimated1rmG: null })]
				}
			])
		);

		expect(result.mode).toBe('assisted');
		expect(result.assisted).toBe(true);
		expect(result.sessions[0].delta).toEqual({ label: '−5 kg assist', positive: true });
		expect(result.sessions[0].sets[0].records.some((r) => r.kind === 'assistance')).toBe(true);
		expect(result.highlights[0]).toEqual({
			label: 'Least assistance',
			value: '−15.0 kg',
			sublabel: '× 8 reps'
		});
		expect(result.charts.map((c) => c.id)).toEqual(['assistance', 'reps']);
	});

	it('tracks longest unbroken hold on timed exercises with rest-paused bouts', () => {
		const result = analyzeExerciseProgress(
			makeInput({ name: 'Plank', loadType: 'bodyweight', measure: 'duration' }, [
				{
					id: 's2',
					kind: 'home',
					startedAt: 2_000_000,
					endedAt: null,
					name: 'Core',
					sets: [
						makeSet({
							id: 'b',
							reps: null,
							displayWeightG: 0,
							durationSeconds: 75,
							bouts: [45, 30],
							estimated1rmG: null
						})
					]
				},
				{
					id: 's1',
					kind: 'home',
					startedAt: 1_000_000,
					endedAt: null,
					name: 'Core',
					sets: [
						makeSet({
							id: 'a',
							reps: null,
							displayWeightG: 0,
							durationSeconds: 30,
							bouts: null,
							estimated1rmG: null
						})
					]
				}
			])
		);

		expect(result.mode).toBe('timed');
		expect(result.timed).toBe(true);
		expect(result.sessions[0].longestHoldSeconds).toBe(45);
		expect(result.sessions[0].totalDurationSeconds).toBe(75);
		expect(result.sessions[0].delta).toEqual({ label: '+15s hold', positive: true });
		expect(result.sessions[0].sets[0].records.some((r) => r.kind === 'duration')).toBe(true);
		expect(result.charts.map((c) => c.id)).toEqual(['longest_hold', 'total_time']);
	});

	it('computes unilateral volume, per-side PRs, and side symmetry balance', () => {
		const result = analyzeExerciseProgress(
			makeInput({ name: 'Concentration Curl', loadType: 'dumbbell', unilateral: true }, [
				{
					id: 's2',
					kind: 'gym',
					startedAt: 2_000_000,
					endedAt: null,
					name: 'Arms',
					sets: [
						makeSet({
							id: 'u2',
							displayWeightG: 12_000,
							reps: 10,
							estimated1rmG: 16_000,
							sides: {
								right: { weightG: 12_000, reps: 10, durationSeconds: null },
								left: { weightG: 10_000, reps: 9, durationSeconds: null }
							}
						})
					]
				},
				{
					id: 's1',
					kind: 'gym',
					startedAt: 1_000_000,
					endedAt: null,
					name: 'Arms',
					sets: [
						makeSet({
							id: 'u1',
							displayWeightG: 10_000,
							reps: 10,
							estimated1rmG: 13_333,
							sides: {
								right: { weightG: 10_000, reps: 10, durationSeconds: null },
								left: { weightG: 10_000, reps: 8, durationSeconds: null }
							}
						})
					]
				}
			])
		);

		expect(result.sessions[0].volumeG).toBe(12_000 * 10 + 10_000 * 9);
		expect(result.sessions[0].sets[0].records.map((r) => r.side)).toContain('right');
		expect(result.sideBalance).not.toBeNull();
		expect(result.sideBalance?.symmetryPercent).toBeGreaterThan(70);
		expect(result.sideBalance?.symmetryPercent).toBeLessThan(100);
		expect(result.sideBalance?.note).toContain('Right side leads');
	});
});
