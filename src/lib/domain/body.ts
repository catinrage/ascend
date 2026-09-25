export interface WeightedPoint {
	measuredAt: number;
	weightG: number;
}

/** A calendar day's weigh-ins averaged into one value. */
export interface DailyWeight {
	/** The latest weigh-in of the day, so a rolling average at this time covers the whole day. */
	measuredAt: number;
	weightG: number;
	/** How many weigh-ins were averaged. */
	count: number;
}

/** Local midnight, so weigh-ins group by the day they were taken on. */
function dayStart(ms: number): number {
	return new Date(ms).setHours(0, 0, 0, 0);
}

/** One value per day, oldest first: the mean of that day's weigh-ins. */
export function dailyAverages(points: WeightedPoint[]): DailyWeight[] {
	const days = new Map<number, { measuredAt: number; sum: number; count: number }>();
	for (const point of points) {
		const key = dayStart(point.measuredAt);
		const day = days.get(key) ?? { measuredAt: point.measuredAt, sum: 0, count: 0 };
		day.measuredAt = Math.max(day.measuredAt, point.measuredAt);
		day.sum += point.weightG;
		day.count += 1;
		days.set(key, day);
	}
	return [...days.entries()]
		.sort(([a], [b]) => a - b)
		.map(([, day]) => ({
			measuredAt: day.measuredAt,
			weightG: Math.round(day.sum / day.count),
			count: day.count
		}));
}

/**
 * Mean weight over the window ending at `at`. Each day counts once (as the mean of its
 * weigh-ins), so weighing in three times on one day does not outweigh the other days.
 */
export function rollingAverage(
	points: WeightedPoint[],
	windowMs: number,
	at: number
): number | null {
	const inWindow = points.filter((p) => p.measuredAt <= at && p.measuredAt > at - windowMs);
	if (inWindow.length === 0) return null;
	const days = dailyAverages(inWindow);
	const sum = days.reduce((a, day) => a + day.weightG, 0);
	return Math.round(sum / days.length);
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
