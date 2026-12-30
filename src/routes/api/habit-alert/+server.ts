import { z } from 'zod';
import { json, type RequestEvent } from '@sveltejs/kit';
import { checkHabit, readAlerts, habitData } from '$lib/core/habits/service';
import { habitStats, localDay } from '$lib/domain/habits';
import { simple } from '$lib/domain/habit-templates';
import { snooze } from '$lib/server/habit-reminders';

const input = z.object({
	action: z.enum(['done', '15', '30', '60']),
	alert: z.object({
		id: z.uuid().optional(),
		day: z.iso.date(),
		group: z.enum(['Morning', 'Evening', 'Streaks']).optional()
	})
});
export async function POST({ request }: RequestEvent) {
	if (request.headers.get('x-ascend-alert') !== '1') return new Response(null, { status: 403 });
	const parsed = input.safeParse(await request.json());
	const prefs = readAlerts('UTC');
	if (!parsed.success || !prefs.enabled) return new Response(null, { status: 400 });
	const { action, alert } = parsed.data;
	const { timeZone } = prefs;
	const { histories, activity } = await habitData(timeZone);
	const h = histories.find((h) => h.id === alert.id);
	const stats = h && habitStats(h, alert.day, activity);
	const canCheck = !!stats && simple(stats.config.kind);
	if (alert.day !== localDay(timeZone) || (!alert.group && !stats))
		return new Response(null, { status: 400 });
	if (action === 'done') {
		if (!canCheck || !stats?.due) return new Response(null, { status: 400 });
		if (!stats.done) await checkHabit({ id: stats.id, day: alert.day, done: true, timeZone });
	} else
		snooze(
			{
				...alert,
				canCheck,
				time: '',
				title: h?.name ?? 'Ascend',
				body: 'Time for your habit check-in.'
			},
			Number(action)
		);
	return json({ ok: true });
}
