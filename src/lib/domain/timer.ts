// Timer engine: absolute endsAt is authoritative, never decrement counters.

export interface TimerState {
	startedAt: number;
	durationMs: number;
	endsAt: number;
	pausedAt: number | null;
	remainingAtPauseMs: number | null;
}

export function startTimer(durationMs: number, now = Date.now()): TimerState {
	return {
		startedAt: now,
		durationMs,
		endsAt: now + durationMs,
		pausedAt: null,
		remainingAtPauseMs: null
	};
}

export function remainingMs(timer: TimerState, now = Date.now()): number {
	if (timer.pausedAt != null && timer.remainingAtPauseMs != null) {
		return Math.max(0, timer.remainingAtPauseMs);
	}
	return Math.max(0, timer.endsAt - now);
}

export function pauseTimer(timer: TimerState, now = Date.now()): TimerState {
	if (timer.pausedAt != null) return timer;
	return { ...timer, pausedAt: now, remainingAtPauseMs: remainingMs(timer, now) };
}

export function resumeTimer(timer: TimerState, now = Date.now()): TimerState {
	if (timer.pausedAt == null || timer.remainingAtPauseMs == null) return timer;
	return {
		...timer,
		pausedAt: null,
		remainingAtPauseMs: null,
		endsAt: now + timer.remainingAtPauseMs
	};
}

export function extendTimer(timer: TimerState, extraMs: number): TimerState {
	if (timer.pausedAt != null && timer.remainingAtPauseMs != null) {
		return { ...timer, remainingAtPauseMs: timer.remainingAtPauseMs + extraMs };
	}
	return { ...timer, endsAt: timer.endsAt + extraMs, durationMs: timer.durationMs + extraMs };
}

export function formatClock(ms: number): string {
	const totalSec = Math.max(0, Math.ceil(ms / 1000));
	const m = Math.floor(totalSec / 60);
	const s = totalSec % 60;
	return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface StopwatchState {
	startedAt: number | null;
	accumulatedMs: number;
}

export function startStopwatch(now = Date.now()): StopwatchState {
	return { startedAt: now, accumulatedMs: 0 };
}

export function stopwatchElapsedMs(stopwatch: StopwatchState, now = Date.now()): number {
	return stopwatch.accumulatedMs + (stopwatch.startedAt === null ? 0 : now - stopwatch.startedAt);
}

export function pauseStopwatch(stopwatch: StopwatchState, now = Date.now()): StopwatchState {
	if (stopwatch.startedAt === null) return stopwatch;
	return { startedAt: null, accumulatedMs: stopwatchElapsedMs(stopwatch, now) };
}

export function resumeStopwatch(stopwatch: StopwatchState, now = Date.now()): StopwatchState {
	if (stopwatch.startedAt !== null) return stopwatch;
	return { ...stopwatch, startedAt: now };
}

export interface IntervalTimerState {
	workMs: number;
	restMs: number;
	totalRounds: number;
	round: number;
	phase: 'work' | 'rest' | 'complete';
	startedAt: number;
	endsAt: number;
	pausedAt: number | null;
	remainingAtPauseMs: number | null;
}

export function startIntervalTimer(
	workMs: number,
	restMs: number,
	totalRounds: number,
	now = Date.now()
): IntervalTimerState {
	return {
		workMs,
		restMs,
		totalRounds,
		round: 1,
		phase: 'work',
		startedAt: now,
		endsAt: now + workMs,
		pausedAt: null,
		remainingAtPauseMs: null
	};
}

export function intervalRemainingMs(interval: IntervalTimerState, now = Date.now()): number {
	if (interval.phase === 'complete') return 0;
	if (interval.pausedAt !== null && interval.remainingAtPauseMs !== null) {
		return interval.remainingAtPauseMs;
	}
	return Math.max(0, interval.endsAt - now);
}

export function advanceIntervalTimer(
	interval: IntervalTimerState,
	now = Date.now()
): IntervalTimerState {
	if (interval.phase === 'complete' || interval.pausedAt !== null || now < interval.endsAt) {
		return interval;
	}
	let next = interval;
	while (next.phase !== 'complete' && now >= next.endsAt) {
		const nextStartedAt = next.endsAt;
		if (next.phase === 'work' && next.restMs > 0) {
			next = {
				...next,
				phase: 'rest',
				startedAt: nextStartedAt,
				endsAt: nextStartedAt + next.restMs
			};
		} else if (next.round >= next.totalRounds) {
			next = { ...next, phase: 'complete', startedAt: nextStartedAt, endsAt: nextStartedAt };
		} else {
			next = {
				...next,
				phase: 'work',
				round: next.round + 1,
				startedAt: nextStartedAt,
				endsAt: nextStartedAt + next.workMs
			};
		}
	}
	return next;
}

export function pauseIntervalTimer(
	interval: IntervalTimerState,
	now = Date.now()
): IntervalTimerState {
	if (interval.pausedAt !== null || interval.phase === 'complete') return interval;
	return {
		...interval,
		pausedAt: now,
		remainingAtPauseMs: intervalRemainingMs(interval, now)
	};
}

export function resumeIntervalTimer(
	interval: IntervalTimerState,
	now = Date.now()
): IntervalTimerState {
	if (interval.pausedAt === null || interval.remainingAtPauseMs === null) return interval;
	return {
		...interval,
		startedAt: now,
		endsAt: now + interval.remainingAtPauseMs,
		pausedAt: null,
		remainingAtPauseMs: null
	};
}
