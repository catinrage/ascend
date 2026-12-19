import { describe, expect, it } from 'vitest';
import { evaluateOverloadCue, type RecentSessionInput } from './overload-cue';

const day = 86_400_000;
const now = Date.UTC(2026, 11, 19, 12, 0, 0);

function session(
	id: string,
	daysAgo: number,
	name: string,
	sets: RecentSessionInput['sets']
): RecentSessionInput {
	return {
		sessionId: id,
		startedAt: now - daysAgo * day,
		name,
		sets
	};
}

describe('evaluateOverloadCue', () => {
	it('returns null when there is no prior history', () => {
		expect(
			evaluateOverloadCue({
				recentSessions: [],
				target: { setCount: 3, minReps: 8, maxReps: 10 },
				loadType: 'barbell',
				measure: 'reps',
				now
			})
		).toBeNull();
	});

	it('triggers double-progression overload with standard and dumbbell steps', () => {
		const recent = [
			session('s3', 2, 'Push A', [
				{ type: 'warmup', displayWeightG: 40_000, reps: 10, durationSeconds: null },
				{ type: 'working', displayWeightG: 80_000, reps: 10, durationSeconds: null, rir: 1 },
				{ type: 'working', displayWeightG: 80_000, reps: 10, durationSeconds: null, rir: 1 },
				{ type: 'working', displayWeightG: 80_000, reps: 10, durationSeconds: null, rir: 0 }
			]),
			session('s2', 6, 'Push A', [
				{ type: 'working', displayWeightG: 80_000, reps: 10, durationSeconds: null },
				{ type: 'working', displayWeightG: 80_000, reps: 9, durationSeconds: null },
				{ type: 'working', displayWeightG: 80_000, reps: 9, durationSeconds: null }
			]),
			session('s1', 10, 'Push A', [
				{ type: 'working', displayWeightG: 77_500, reps: 10, durationSeconds: null }
			])
		];

		const barbell = evaluateOverloadCue({
			recentSessions: recent,
			target: { setCount: 3, minReps: 8, maxReps: 10 },
			loadType: 'barbell',
			measure: 'reps',
			now
		});

		expect(barbell?.tone).toBe('overload');
		expect(barbell?.badge).toBe('Ready to overload');
		expect(barbell?.trySet).toMatchObject({
			label: 'Try 82.5 kg × 8',
			weightG: 82_500,
			reps: 8
		});
		expect(barbell?.sessions).toHaveLength(3);
		expect(barbell?.sessions[0].dateLabel).toBe('2d ago');
		expect(barbell?.sessions[0].warmupCount).toBe(1);
		expect(barbell?.sessions[0].sets[0]).toEqual({
			index: 0,
			label: '80 kg × 10',
			rirLabel: '1 RIR'
		});
		expect(barbell?.lastSummaryCompact).toBe('80 kg × 10');

		const dumbbell = evaluateOverloadCue({
			recentSessions: recent,
			target: { setCount: 3, minReps: 8, maxReps: 10 },
			loadType: 'dumbbell_per_hand',
			measure: 'reps',
			now
		});
		expect(dumbbell?.trySet?.weightG).toBe(81_000);
	});

	it('suggests building reps when inside target range', () => {
		const cue = evaluateOverloadCue({
			recentSessions: [
				session('s1', 1, 'Push', [
					{ type: 'working', displayWeightG: 80_000, reps: 10, durationSeconds: null },
					{ type: 'working', displayWeightG: 80_000, reps: 9, durationSeconds: null },
					{ type: 'working', displayWeightG: 80_000, reps: 8, durationSeconds: null }
				])
			],
			target: { setCount: 3, minReps: 8, maxReps: 10 },
			loadType: 'machine_stack',
			measure: 'reps',
			now
		});

		expect(cue?.tone).toBe('build');
		expect(cue?.badge).toBe('Build reps');
		expect(cue?.summary).toBe('Stay at 80 kg — beat 10, 9, 8 reps toward 3 × 10.');
		expect(cue?.trySet).toBeNull();
		expect(cue?.sessions[0].dateLabel).toBe('Yesterday');
	});

	it('suggests consolidating load when most sets miss the floor reps', () => {
		const cue = evaluateOverloadCue({
			recentSessions: [
				session('s1', 0, 'Legs', [
					{ type: 'working', displayWeightG: 100_000, reps: 7, durationSeconds: null },
					{ type: 'working', displayWeightG: 100_000, reps: 6, durationSeconds: null },
					{ type: 'working', displayWeightG: 100_000, reps: 8, durationSeconds: null }
				])
			],
			target: { setCount: 3, minReps: 8, maxReps: 10 },
			loadType: 'barbell',
			measure: 'reps',
			now
		});

		expect(cue?.tone).toBe('steady');
		expect(cue?.badge).toBe('Consolidate load');
		expect(cue?.sessions[0].dateLabel).toBe('Today');
	});

	it('waits for both sides on unilateral exercises before recommending overload', () => {
		const laggingLeft = evaluateOverloadCue({
			recentSessions: [
				session('s1', 3, 'Arms', [
					{
						type: 'working',
						displayWeightG: 12_000,
						reps: 10,
						durationSeconds: null,
						sides: {
							right: { weightG: 12_000, reps: 10, durationSeconds: null },
							left: { weightG: 12_000, reps: 8, durationSeconds: null }
						}
					},
					{
						type: 'working',
						displayWeightG: 12_000,
						reps: 10,
						durationSeconds: null,
						sides: {
							right: { weightG: 12_000, reps: 10, durationSeconds: null },
							left: { weightG: 12_000, reps: 9, durationSeconds: null }
						}
					}
				])
			],
			target: { setCount: 2, minReps: 8, maxReps: 10 },
			loadType: 'dumbbell_per_hand',
			measure: 'reps',
			now
		});
		expect(laggingLeft?.tone).toBe('build');

		const bothCleared = evaluateOverloadCue({
			recentSessions: [
				session('s1', 3, 'Arms', [
					{
						type: 'working',
						displayWeightG: 12_000,
						reps: 10,
						durationSeconds: null,
						sides: {
							right: { weightG: 12_000, reps: 10, durationSeconds: null },
							left: { weightG: 12_000, reps: 10, durationSeconds: null }
						}
					},
					{
						type: 'working',
						displayWeightG: 12_000,
						reps: 10,
						durationSeconds: null,
						sides: {
							right: { weightG: 12_000, reps: 10, durationSeconds: null },
							left: { weightG: 12_000, reps: 10, durationSeconds: null }
						}
					}
				])
			],
			target: { setCount: 2, minReps: 8, maxReps: 10 },
			loadType: 'dumbbell_per_hand',
			measure: 'reps',
			now
		});
		expect(bothCleared?.tone).toBe('overload');
		expect(bothCleared?.trySet?.sides?.right.weightG).toBe(13_000);
		expect(bothCleared?.trySet?.sides?.left.weightG).toBe(13_000);
	});

	it('recommends less assistance on bodyweight_assisted exercises', () => {
		const cue = evaluateOverloadCue({
			recentSessions: [
				session('s1', 4, 'Pull', [
					{ type: 'working', displayWeightG: 20_000, reps: 10, durationSeconds: null },
					{ type: 'working', displayWeightG: 20_000, reps: 10, durationSeconds: null },
					{ type: 'working', displayWeightG: 20_000, reps: 10, durationSeconds: null }
				])
			],
			target: { setCount: 3, minReps: 8, maxReps: 10 },
			loadType: 'bodyweight_assisted',
			measure: 'reps',
			now
		});

		expect(cue?.tone).toBe('overload');
		expect(cue?.badge).toBe('Reduce assistance');
		expect(cue?.trySet).toMatchObject({
			label: 'Try −17.5 kg',
			weightG: 17_500,
			reps: 8
		});
		expect(cue?.sessions[0].sets[0].label).toBe('−20 kg × 10');
	});
});
