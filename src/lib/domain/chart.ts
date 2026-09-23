// Geometry for the app's lightweight SVG charts. Positions are percentages of the
// plot area so charts scale with their container without measuring the DOM.

export type ChartDomain = { min: number; max: number };

export function chartDomain(
	values: (number | null | undefined)[],
	{ zeroBaseline = false }: { zeroBaseline?: boolean } = {}
): ChartDomain {
	const present = values.filter((value): value is number => Number.isFinite(value));
	if (present.length === 0) return { min: 0, max: 1 };
	const low = Math.min(...present);
	const high = Math.max(...present);
	if (zeroBaseline) return { min: Math.min(0, low), max: high > 0 ? high : 1 };
	const padding = high === low ? 1 : (high - low) * 0.1;
	return { min: round(low - padding), max: round(high + padding) };
}

export function yPercent(value: number, domain: ChartDomain): number {
	const span = domain.max - domain.min || 1;
	return round(100 - ((value - domain.min) / span) * 100);
}

export function xPercent(index: number, count: number): number {
	return count <= 1 ? 50 : round((index / (count - 1)) * 100);
}

function round(value: number): number {
	return Math.round(value * 1000) / 1000;
}
