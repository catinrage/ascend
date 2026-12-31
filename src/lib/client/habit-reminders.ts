import { Capacitor } from '@capacitor/core';
import {
	LocalNotifications as notifications,
	type LocalNotificationSchema
} from '@capacitor/local-notifications';
import { shiftDay, localDay, habitStats } from '$lib/domain/habits';
import { reminders, type Reminder } from '$lib/domain/habit-reminders';
import { browserTimeZone } from '$lib/features/achievements/time-zone';
import { enablePush } from '$lib/client/push';
import { lock } from '$lib/client/lock.svelte';
import { publishWidget } from './habit-widget.svelte';
import { goto } from '$app/navigation';

export async function permission() {
	if (!__ASCEND_LOCAL_DB__) return enablePush();
	if (!Capacitor.isNativePlatform()) return false;
	return (await notifications.requestPermissions()).display === 'granted';
}
const channelId = 'ascend-habits';
function notification(alert: Reminder, id: number, at: Date): LocalNotificationSchema {
	return {
		id,
		title: lock.enabled ? 'Ascend' : alert.title,
		body: lock.enabled ? 'Check your habits.' : alert.body,
		actionTypeId: alert.canCheck ? 'habit-check' : 'habit',
		channelId,
		extra: { habit: alert },
		schedule: { at, allowWhileIdle: true }
	};
}
let chain = Promise.resolve();
export function syncReminders() {
	if (!__ASCEND_LOCAL_DB__ || !Capacitor.isNativePlatform()) return Promise.resolve();
	chain = chain
		.catch(() => {})
		.then(async () => {
			const { habitData } = await import('$lib/core/habits/service');
			const zone = browserTimeZone(),
				today = localDay(zone);
			const { histories, activity, alerts } = await habitData(zone);
			const habits = histories.map((h) => habitStats(h, today, activity));
			await publishWidget(habits, today, lock.enabled || !lock.ready);
			const pending = await notifications.getPending();
			const cancel = pending.notifications.filter(
				(n) =>
					n.extra?.habit &&
					(!alerts.enabled ||
						n.id < 1000000 ||
						!habits.some(
							(h) =>
								h.due &&
								!h.done &&
								h.status(today) !== 'slip' &&
								(!n.extra.habit.id || h.id === n.extra.habit.id)
						))
			);
			if (cancel.length) await notifications.cancel({ notifications: cancel });
			if (!alerts.enabled) return;
			await notifications.createChannel({ id: channelId, name: 'Habit reminders', importance: 4 });
			const actions = [15, 30, 60].map((minutes) => ({
				id: String(minutes),
				title: minutes + ' min',
				foreground: true
			}));
			await notifications.registerActionTypes({
				types: [
					{
						id: 'habit-check',
						actions: [{ id: 'done', title: 'Done', foreground: true }, ...actions]
					},
					{ id: 'habit', actions }
				]
			});
			const queue: LocalNotificationSchema[] = [];
			for (let i = 0; i < 14; i++) {
				const day = shiftDay(today, i);
				for (const a of reminders(habits, alerts, day, i > 0)) {
					const at = new Date(day + 'T' + a.time);
					if (at.getTime() > Date.now()) queue.push(notification(a, 10000 + queue.length, at));
				}
			}
			if (queue.length) await notifications.schedule({ notifications: queue.slice(0, 400) });
		});
	return chain;
}
export async function snoozeHabit(alert: Reminder, minutes: number) {
	if (!__ASCEND_LOCAL_DB__) {
		const res = await fetch('/api/habit-alert', {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-ascend-alert': '1' },
			body: JSON.stringify({ alert, action: String(minutes) })
		});
		if (!res.ok) throw new Error('Enable reminders first.');
	} else if (Capacitor.isNativePlatform()) {
		const id = 1000000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 1000000000);
		await notifications.schedule({
			notifications: [notification(alert, id, new Date(Date.now() + minutes * 60000))]
		});
	} else throw new Error('Use the Android app for reminders.');
}
export function listenForHabits() {
	if (!__ASCEND_LOCAL_DB__ || !Capacitor.isNativePlatform()) return;
	const handle = notifications.addListener('localNotificationActionPerformed', async (e) => {
		const alert: Reminder | undefined = e.notification.extra?.habit;
		if (!alert) return;
		if (!lock.locked) {
			if (e.actionId === 'done' && alert.id && alert.canCheck) {
				const { setHabitCheckin } = await import('$lib/features/habits/habits.remote');
				await setHabitCheckin({
					id: alert.id,
					day: alert.day,
					done: true,
					timeZone: browserTimeZone()
				});
				await syncReminders();
			} else if (['15', '30', '60'].includes(e.actionId))
				await snoozeHabit(alert, Number(e.actionId));
		}
		await goto('/habits');
	});
	return () => {
		void handle.then((h) => h.remove());
	};
}
