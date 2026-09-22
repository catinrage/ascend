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
			exercises: [
				{
					name: 'Bench press',
					isSkipped: 0,
					sets: [{ type: 'working', displayWeightG: 80_000, reps: 10, rir: 2 }]
				}
			]
		});

		expect(text).toContain('64 min · 1 sets · 800 kg volume');
		expect(text).toContain('Bench press\n  80.0 kg × 10 reps · 2 RIR');
		expect(text).toContain('Tracked with Ascend');
	});
});
