import { describe, expect, it } from 'vitest';
import { buildWorkoutShareText } from './workout-summary';

describe('buildWorkoutShareText', () => {
	it('formats session totals and exercise sets', () => {
		const text = buildWorkoutShareText({
			name: 'Push day',
			planName: 'Month 1',
			startedAt: Date.UTC(2026, 8, 22),
			durationMinutes: 64,
			setCount: 1,
			volumeG: 800_000,
			satisfaction: 4,
			reflection: 'Incline felt good.',
			exercises: [
				{
					name: 'Bench press',
					isSkipped: 0,
					sets: [
						{ type: 'working', displayWeightG: 80_000, reps: 10, durationSeconds: null, rir: 2 }
					]
				},
				{
					name: 'Plank',
					isSkipped: 0,
					sets: [{ type: 'working', displayWeightG: 0, reps: null, durationSeconds: 60, rir: null }]
				}
			]
		});

		expect(text).toContain('64 min · 1 sets · 800 kg volume\nFelt: Good (4/5)\nIncline felt good.');
		expect(text).toContain('Bench press\n  80.0 kg × 10 reps · 2 RIR');
		expect(text).toContain('Plank\n  1 min\n');
		expect(text).toContain('Tracked with Ascend');
	});

	it('leaves out the volume of a bodyweight workout and counts its reps once', () => {
		const text = buildWorkoutShareText({
			name: 'Home workout',
			planName: null,
			startedAt: Date.UTC(2026, 8, 28),
			durationMinutes: 12,
			setCount: 1,
			volumeG: 0,
			exercises: [
				{
					name: 'Dead Bug',
					isSkipped: 0,
					sets: [{ type: 'working', displayWeightG: 0, reps: 10, durationSeconds: null, rir: null }]
				}
			]
		});

		expect(text).toContain('12 min · 1 sets\n');
		expect(text).not.toContain('volume');
		expect(text).toContain('Dead Bug\n  10 reps\n');
	});
});
