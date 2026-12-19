import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const REST_CHANNEL_ID = 'ascend-rest';
const REST_NOTIFICATION_ID = 1001;
const ENABLED_KEY = 'ascend:mobile-rest-alerts';

let webTimer: ReturnType<typeof setTimeout> | null = null;

function isNative(): boolean {
	return Capacitor.isNativePlatform();
}

async function ensureChannel(): Promise<void> {
	if (!isNative()) return;
	try {
		await LocalNotifications.createChannel({
			id: REST_CHANNEL_ID,
			name: 'Rest timer',
			description: 'Alerts when a workout rest timer ends',
			importance: 5,
			visibility: 1,
			vibration: true
		});
	} catch {
		// Channel creation is Android-only; ignore on platforms that don't support it.
	}
}

export function mobileNotificationsSupported(): boolean {
	if (isNative()) return true;
	return typeof window !== 'undefined' && 'Notification' in window;
}

export async function mobileNotificationsEnabled(): Promise<boolean> {
	if (!mobileNotificationsSupported()) return false;
	if (typeof localStorage === 'undefined' || localStorage.getItem(ENABLED_KEY) !== '1') {
		return false;
	}
	if (isNative()) {
		const status = await LocalNotifications.checkPermissions();
		return status.display === 'granted';
	}
	return Notification.permission === 'granted';
}

export async function enableMobileNotifications(): Promise<boolean> {
	if (!mobileNotificationsSupported()) return false;
	if (isNative()) {
		const status = await LocalNotifications.requestPermissions();
		if (status.display !== 'granted') return false;
		await ensureChannel();
		localStorage.setItem(ENABLED_KEY, '1');
		return true;
	}
	const permission = await Notification.requestPermission();
	if (permission !== 'granted') return false;
	localStorage.setItem(ENABLED_KEY, '1');
	return true;
}

export async function disableMobileNotifications(): Promise<void> {
	if (typeof localStorage !== 'undefined') localStorage.setItem(ENABLED_KEY, '0');
	await cancelMobileRestAlert();
}

export async function scheduleMobileRestAlert(alert: {
	endsAt: number;
	title: string;
	body: string;
}): Promise<{ scheduled: boolean }> {
	await cancelMobileRestAlert();
	const delay = alert.endsAt - Date.now();
	if (delay <= 0) return { scheduled: false };
	if (!(await mobileNotificationsEnabled())) return { scheduled: false };

	if (isNative()) {
		await ensureChannel();
		await LocalNotifications.schedule({
			notifications: [
				{
					id: REST_NOTIFICATION_ID,
					title: alert.title,
					body: alert.body,
					channelId: REST_CHANNEL_ID,
					schedule: {
						at: new Date(alert.endsAt),
						allowWhileIdle: true
					}
				}
			]
		});
		return { scheduled: true };
	}

	webTimer = setTimeout(() => {
		webTimer = null;
		if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
			new Notification(alert.title, { body: alert.body, tag: 'rest' });
		}
	}, delay);
	return { scheduled: true };
}

export async function cancelMobileRestAlert(): Promise<{ cancelled: boolean }> {
	if (webTimer) {
		clearTimeout(webTimer);
		webTimer = null;
	}
	if (isNative()) {
		await LocalNotifications.cancel({
			notifications: [{ id: REST_NOTIFICATION_ID }]
		}).catch(() => undefined);
	}
	return { cancelled: true };
}
