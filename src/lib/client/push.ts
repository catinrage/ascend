// Lock-screen rest alerts: this device subscribes to web push, and the server sends the
// alert when a rest ends, even while the phone sleeps. iPhones need Ascend added to the
// home screen first.

import {
	getPushPublicKey,
	subscribeToPush,
	unsubscribeFromPush
} from '$lib/features/push/push.remote';

const isLocalDb = typeof __ASCEND_LOCAL_DB__ !== 'undefined' && __ASCEND_LOCAL_DB__;

export function pushSupported(): boolean {
	if (isLocalDb) return true;
	return (
		typeof window !== 'undefined' &&
		'serviceWorker' in navigator &&
		'PushManager' in window &&
		'Notification' in window
	);
}

async function registration() {
	return navigator.serviceWorker.ready;
}

/** Whether this device gets lock-screen rest alerts. */
export async function pushEnabled(): Promise<boolean> {
	if (isLocalDb) {
		const { mobileNotificationsEnabled } = await import('$lib/mobile/notifications');
		return mobileNotificationsEnabled();
	}
	if (!pushSupported() || Notification.permission !== 'granted') return false;
	return Boolean(await (await registration()).pushManager.getSubscription());
}

function keyBytes(base64Url: string) {
	const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4))
		.replaceAll('-', '+')
		.replaceAll('_', '/');
	return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

/** Asks for permission and subscribes this device. Resolves false when it was refused. */
export async function enablePush(): Promise<boolean> {
	if (isLocalDb) {
		const { enableMobileNotifications } = await import('$lib/mobile/notifications');
		return enableMobileNotifications();
	}
	if (!pushSupported()) return false;
	if ((await Notification.requestPermission()) !== 'granted') return false;
	const pushManager = (await registration()).pushManager;
	const subscription =
		(await pushManager.getSubscription()) ??
		(await pushManager.subscribe({
			userVisibleOnly: true,
			applicationServerKey: keyBytes(await getPushPublicKey())
		}));
	const json = subscription.toJSON();
	await subscribeToPush({
		endpoint: subscription.endpoint,
		keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' }
	});
	return true;
}

export async function disablePush() {
	if (isLocalDb) {
		const { disableMobileNotifications } = await import('$lib/mobile/notifications');
		await disableMobileNotifications();
		return;
	}
	if (!pushSupported()) return;
	const subscription = await (await registration()).pushManager.getSubscription();
	if (!subscription) return;
	await unsubscribeFromPush({ endpoint: subscription.endpoint }).catch(() => undefined);
	await subscription.unsubscribe();
}
