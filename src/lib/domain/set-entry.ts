// What was actually done in one set. A set that could not be done in one go can be
// broken into bouts ("10+10+10" seconds of hanging, "5+3+2" reps); the set then counts
// the total, and the bouts show how it was split.
import { durationInputValue, parseDuration } from './duration';

export type SetMeasure = 'reps' | 'duration';
export type SetEntry = { total: number; bouts: number[] | null };

const MAX_BOUTS = 20;
const MAX_REPS = 1000;

/** Parses `10`, `1:30` or a broken set like `10+10+10`. Null when empty or invalid. */
export function parseSetEntry(value: unknown, measure: SetMeasure): SetEntry | null {
	if (typeof value === 'number') value = String(value);
	if (typeof value !== 'string' || value.trim() === '') return null;
	const parts = value.split('+').map((part) => parseAmount(part, measure));
	if (parts.length > MAX_BOUTS || parts.some((part) => part === null)) return null;
	const bouts = parts as number[];
	const total = bouts.reduce((sum, bout) => sum + bout, 0);
	return { total, bouts: bouts.length > 1 ? bouts : null };
}

function parseAmount(text: string, measure: SetMeasure): number | null {
	if (measure === 'duration') return parseDuration(text);
	const trimmed = text.trim();
	if (!/^\d+$/.test(trimmed)) return null;
	const reps = Number(trimmed);
	return reps >= 1 && reps <= MAX_REPS ? reps : null;
}

/** The text to put back in the field when correcting a set: `10`, `1:30`, `10+10+10`. */
export function setEntryInputValue(entry: SetEntry, measure: SetMeasure): string {
	const format = (amount: number) =>
		measure === 'duration' ? durationInputValue(amount) : String(amount);
	return (entry.bouts ?? [entry.total]).map(format).join('+');
}

/** The longest unbroken hold in a timed set, which is what records compare. */
export function longestBout(set: { durationSeconds: number | null; bouts: number[] | null }) {
	if (set.bouts?.length) return Math.max(...set.bouts);
	return set.durationSeconds ?? 0;
}

/** Reads the stored bouts column; anything unexpected is treated as an unbroken set. */
export function parseBouts(json: string | null): number[] | null {
	if (!json) return null;
	try {
		const parsed: unknown = JSON.parse(json);
		return Array.isArray(parsed) && parsed.every((item) => Number.isInteger(item))
			? (parsed as number[])
			: null;
	} catch {
		return null;
	}
}
