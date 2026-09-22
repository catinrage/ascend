import { describe, expect, it } from 'vitest';
import {
	advanceIntervalTimer,
	intervalRemainingMs,
	pauseStopwatch,
	startIntervalTimer,
	startStopwatch,
	stopwatchElapsedMs
} from './timer';

describe('stopwatch', () => {
	it('keeps accumulated time after pausing', () => {
		const started = startStopwatch(1_000);
		const paused = pauseStopwatch(started, 4_500);
		expect(stopwatchElapsedMs(paused, 9_000)).toBe(3_500);
	});
});

describe('interval timer', () => {
	it('advances from work to rest using absolute timestamps', () => {
		const timer = startIntervalTimer(30_000, 15_000, 3, 1_000);
		const rest = advanceIntervalTimer(timer, 32_000);
		expect(rest.phase).toBe('rest');
		expect(rest.round).toBe(1);
		expect(intervalRemainingMs(rest, 32_000)).toBe(14_000);
	});

	it('catches up after a suspended page and completes every round', () => {
		const timer = startIntervalTimer(10_000, 5_000, 2, 0);
		const complete = advanceIntervalTimer(timer, 30_000);
		expect(complete.phase).toBe('complete');
		expect(complete.round).toBe(2);
	});
});
