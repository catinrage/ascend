// Times for exercises tracked by duration (holds, stretches, cardio). Stored as whole seconds.

const CLOCK = /^(?:(\d+):)?(\d+):(\d{1,2})$/;
const UNITS = /^(?:(\d+)\s*m(?:in)?)?\s*(?:(\d+)\s*s(?:ec)?)?$/;
const MAX_SECONDS = 24 * 3600;

/**
 * Parses what someone types into a time field: `45` (seconds), `1:30`, `1:05:00`,
 * `90s`, `2m`, `2 min` or `1m 30s`. Returns whole seconds, or null when empty or invalid.
 */
export function parseDuration(value: unknown): number | null {
	if (typeof value === 'number') return validSeconds(value);
	if (typeof value !== 'string') return null;
	const text = value.trim().toLowerCase();
	if (text === '') return null;
	if (/^\d+$/.test(text)) return validSeconds(Number(text));
	const clock = CLOCK.exec(text);
	if (clock) {
		const [hours, minutes, seconds] = [clock[1], clock[2], clock[3]].map((part) =>
			Number(part ?? 0)
		);
		if (seconds >= 60 || (clock[1] !== undefined && minutes >= 60)) return null;
		return validSeconds(hours * 3600 + minutes * 60 + seconds);
	}
	const units = UNITS.exec(text);
	if (units && (units[1] !== undefined || units[2] !== undefined)) {
		return validSeconds(Number(units[1] ?? 0) * 60 + Number(units[2] ?? 0));
	}
	return null;
}

function validSeconds(seconds: number) {
	return Number.isInteger(seconds) && seconds > 0 && seconds <= MAX_SECONDS ? seconds : null;
}

/** `45 s`, `2 min`, `1:30`, `1:05:05`. */
export function formatDuration(seconds: number): string {
	if (seconds < 60) return `${seconds} s`;
	if (seconds < 3600 && seconds % 60 === 0) return `${seconds / 60} min`;
	return clock(seconds);
}

/** The value to put back in a time field when editing: `45` or `1:30`. */
export function durationInputValue(seconds: number): string {
	return seconds < 60 ? String(seconds) : clock(seconds);
}

function clock(seconds: number) {
	const hours = Math.floor(seconds / 3600);
	const minutes = Math.floor((seconds % 3600) / 60);
	const rest = String(seconds % 60).padStart(2, '0');
	return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}
