export interface WeightedPoint {
	measuredAt: number;
	weightG: number;
}

export function rollingAverage(
	points: WeightedPoint[],
	windowMs: number,
	at: number
): number | null {
	const inWindow = points.filter((p) => p.measuredAt <= at && p.measuredAt > at - windowMs);
	if (inWindow.length === 0) return null;
	const sum = inWindow.reduce((a, p) => a + p.weightG, 0);
	return Math.round(sum / inWindow.length);
}

export function sevenDayAverage(points: WeightedPoint[], at: number): number | null {
	return rollingAverage(points, 7 * 24 * 3600 * 1000, at);
}

export function weightChange(points: WeightedPoint[], fromMs: number, toMs: number): number | null {
	const from = rollingAverage(points, 7 * 24 * 3600 * 1000, fromMs);
	const to = rollingAverage(points, 7 * 24 * 3600 * 1000, toMs);
	if (from == null || to == null) return null;
	return to - from;
}
