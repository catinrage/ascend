// Parses a bound form value into a finite number. A type="number" input binds a
// number (or null/undefined when empty); a text input binds a string that may use
// a decimal comma. Returns null for empty or invalid input.
export function parseDecimal(value: unknown): number | null {
	if (typeof value === 'number') return Number.isFinite(value) ? value : null;
	if (typeof value !== 'string') return null;
	const normalized = value.trim().replace(',', '.');
	if (normalized === '') return null;
	const parsed = Number(normalized);
	return Number.isFinite(parsed) ? parsed : null;
}
