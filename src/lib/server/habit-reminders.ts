import { sendPush } from '$lib/server/push/service';
import { habitData, readAlerts } from '$lib/core/habits/service';
import { habitStats, localDay } from '$lib/domain/habits';
import { reminders, type Reminder } from '$lib/domain/habit-reminders';
import { readLock } from '$lib/server/lock';

const snoozed = new Map<string, { alert: Reminder; at: number }>();
export function snooze(alert: Reminder, minutes: number) {
	snoozed.set(alert.id ?? alert.group ?? 'all', { alert, at: Date.now() + minutes * 60000 });
}
let last = '';
async function deliver() {
	const prefs = readAlerts('UTC');
	if (!prefs.enabled) {
		snoozed.clear();
		return;
	}
	const zone = prefs.timeZone,
		now = Date.now(),
		day = localDay(zone, now);
	const time = new Intl.DateTimeFormat('en-GB', {
		timeZone: zone,
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(now);
	if (last === day + time) return;
	last = day + time;
	const { histories, activity } = await habitData(zone);
	const habits = histories.map((h) => habitStats(h, day, activity));
	const due = reminders(habits, prefs, day);
	for (const [id, pending] of snoozed) {
		if (pending.at > now) continue;
		snoozed.delete(id);
		const h = habits.find((h) => h.id === id);
		if (
			pending.alert.day === day &&
			(h
				? h.due && !h.done && h.status(day) !== 'slip'
				: due.some((a) => a.group === pending.alert.group))
		) {
			due.push({ ...pending.alert, time });
		}
	}
	for (const alert of due.filter((a) => a.time === time)) {
		await sendPush({
			title: readLock() ? 'Ascend' : alert.title,
			body: readLock() ? 'Check your habits.' : alert.body,
			tag: 'habit-' + (alert.id ?? alert.group),
			url: '/habits',
			habit: { ...alert, title: '', body: '' }
		});
	}
}
export function startHabitReminders() {
	const timer = setInterval(
		() => void deliver().catch((e) => console.error('[habit reminders]', e)),
		20000
	);
	timer.unref();
	return () => clearInterval(timer);
}
