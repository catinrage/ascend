import { describe, expect, it } from 'vitest';
import { topSet, trainingInsights, type ExerciseHistory, type TopSet } from './insights';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 9, 28);
const loaded = { assisted: false, timed: false };
const top = (weightG: number, reps: number): TopSet => ({ weightG, reps, durationSeconds: null });
const history = (name: string, tops: TopSet[], options = loaded): ExerciseHistory => ({
	exerciseId: name.toLowerCase().replaceAll(' ', '-'),
	name,
	...options,
	sessions: tops.map((item, index) => ({
		startedAt: NOW - (tops.length - index) * 3 * DAY,
		top: item
	}))
});
const insightsFor = (input: Partial<Parameters<typeof trainingInsights>[0]>) =>
	trainingInsights({ exercises: [], workouts: [], bodyWeights: [], now: NOW, ...input });

describe('topSet', () => {
	it('picks the heaviest set, the least assisted, or the longest', () => {
		expect(topSet([top(60_000, 10), top(65_000, 6)], loaded)).toEqual(top(65_000, 6));
		expect(topSet([top(30_000, 8), top(25_000, 6)], { assisted: true, timed: false })).toEqual(
			top(25_000, 6)
		);
	});
});

describe('trainingInsights', () => {
	it('notes a weight that went up three workouts in a row', () => {
		const [insight] = insightsFor({
			exercises: [history('Lat Pulldown', [top(65_000, 10), top(67_500, 10), top(70_000, 8)])]
		});
		expect(insight).toMatchObject({ kind: 'rising', subject: 'Lat Pulldown' });
		expect(insight.text).toBe('65 → 67.5 → 70 kg over the last 3 workouts.');
	});

	it('counts dropping assistance as going up', () => {
		const [insight] = insightsFor({
			exercises: [
				history('Assisted Dip', [top(30_000, 8), top(25_000, 8), top(20_000, 8)], {
					assisted: true,
					timed: false
				})
			]
		});
		expect(insight.text).toBe('Assistance 30 → 25 → 20 kg over the last 3 workouts.');
	});

	it('notes an exercise that has not beaten its best in four workouts', () => {
		const [insight] = insightsFor({
			exercises: [
				history('Bench Press', [
					top(60_000, 8),
					top(60_000, 8),
					top(57_500, 8),
					top(60_000, 7),
					top(60_000, 8)
				])
			]
		});
		expect(insight).toMatchObject({ kind: 'stalled', tone: 'watch' });
		expect(insight.text).toBe('No better than 60 kg × 8 in the last 4 workouts.');
	});

	it('says nothing about an exercise that is still moving', () => {
		expect(
			insightsFor({
				exercises: [history('Row', [top(50_000, 8), top(50_000, 9), top(52_500, 8)])]
			})
		).toEqual([]);
	});

	it('notes longer workouts', () => {
		const workouts = [60, 62, 61, 63, 72, 75, 74, 75].map((minutes, index) => ({
			startedAt: NOW - (8 - index) * DAY,
			minutes
		}));
		expect(insightsFor({ workouts })[0].text).toBe(
			'Your last 4 workouts averaged 74 min, up from 62 min.'
		);
	});

	it('compares the last 7 days of weigh-ins with the week before', () => {
		const bodyWeights = [
			...[1, 3, 5].map((day) => ({ measuredAt: NOW - day * DAY, weightG: 80_000 })),
			...[8, 10, 12].map((day) => ({ measuredAt: NOW - day * DAY, weightG: 80_500 }))
		];
		expect(insightsFor({ bodyWeights })[0].text).toBe(
			'7-day average fell 0.5 kg from the week before, to 80 kg.'
		);
	});
});
