import { shiftDay, type HabitStats } from './habits';

export function widgetDays(habits: HabitStats[], today: string, privateMode: boolean) {
	// Android can roll forward while the WebView and its SQLite database are closed.
	if (privateMode) return {};
	return Object.fromEntries(
		Array.from({ length: 14 }, (_, offset) => {
			const day = shiftDay(today, offset);
			const rows = habits
				.filter((h) => (offset ? h.status(day) === 'upcoming' : h.due))
				.map((h) => ({
					id: h.id,
					name: h.name,
					done: !offset && h.done,
					avoid: h.config.kind === 'avoid',
					slip: !offset && h.status(day) === 'slip',
					streak: offset ? 0 : h.current
				}));
			// Keep the user's ordering within each group. A reported slip is already logged.
			const pending = rows.filter((row) => !row.done && !row.slip);
			const logged = rows.filter((row) => row.done || row.slip);
			return [
				day,
				{
					total: rows.length,
					done: rows.filter((row) => row.done).length,
					rows: [...pending, ...logged].slice(0, 3)
				}
			] as const;
		})
	);
}
