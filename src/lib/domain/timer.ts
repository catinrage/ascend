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
