// Rest alerts that reach a locked phone. The page cannot run timers while the phone sleeps,
// so the server holds the end of the rest and sends a web push when it is reached.

import webpush, { WebPushError } from 'web-push';
import { eq } from 'drizzle-orm';
import { env } from '$env/dynamic/private';
import { db } from '$lib/server/db';
import { pushKeys, pushSubscriptions } from '$lib/server/db/schema';

const KEYS_ID = 'app';
// Push services ask for a contact for the sender; PUSH_CONTACT (mailto: or https:) overrides it.
const DEFAULT_CONTACT = 'https://github.com/catinrage/ascend';
// A rest alert that cannot be delivered in time is not worth delivering late.
const ALERT_TTL_SECONDS = 60;

export type PushSubscriptionInput = {
	endpoint: string;
	keys: { p256dh: string; auth: string };
};

export type RestAlert = { endsAt: number; title: string; body: string };

/** The key pair that signs push messages, made the first time it is needed. */
function vapidKeys() {
	const stored = db.select().from(pushKeys).where(eq(pushKeys.id, KEYS_ID)).get();
	if (stored) return stored;
	const generated = webpush.generateVAPIDKeys();
	const row = {
		id: KEYS_ID,
		publicKey: generated.publicKey,
		privateKey: generated.privateKey,
		createdAt: Date.now()
	};
	db.insert(pushKeys).values(row).onConflictDoNothing().run();
	return db.select().from(pushKeys).where(eq(pushKeys.id, KEYS_ID)).get() ?? row;
}

export function getPushPublicKey() {
	return vapidKeys().publicKey;
}

export function savePushSubscription(input: PushSubscriptionInput) {
	const row = {
		endpoint: input.endpoint,
		p256dh: input.keys.p256dh,
		auth: input.keys.auth,
		createdAt: Date.now()
	};
	db.insert(pushSubscriptions)
		.values(row)
		.onConflictDoUpdate({
			target: pushSubscriptions.endpoint,
			set: { p256dh: row.p256dh, auth: row.auth }
		})
		.run();
	return { endpoint: row.endpoint };
}

export function deletePushSubscription(endpoint: string) {
	db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint)).run();
	return { endpoint };
}

export function countPushSubscriptions() {
	return db.select().from(pushSubscriptions).all().length;
}

/** Sends a notification to every subscribed device, forgetting those that are gone. */
export async function sendPush(payload: {
	title: string;
	body: string;
	tag: string;
	url: string;
	habit?: import('$lib/domain/habit-reminders').Reminder;
}) {
	const keys = vapidKeys();
	const contact = env.PUSH_CONTACT || DEFAULT_CONTACT;
	const subscriptions = db.select().from(pushSubscriptions).all();
	await Promise.all(
		subscriptions.map(async (subscription) => {
			try {
				await webpush.sendNotification(
					{
						endpoint: subscription.endpoint,
						keys: { p256dh: subscription.p256dh, auth: subscription.auth }
					},
					JSON.stringify(payload),
					{
						TTL: ALERT_TTL_SECONDS,
						urgency: 'high',
						vapidDetails: {
							subject: contact,
							publicKey: keys.publicKey,
							privateKey: keys.privateKey
						}
					}
				);
			} catch (error) {
				// 404 and 410 mean the browser dropped the subscription.
				if (
					error instanceof WebPushError &&
					(error.statusCode === 404 || error.statusCode === 410)
				) {
					deletePushSubscription(subscription.endpoint);
					return;
				}
				console.error('[push] could not send a rest alert', error);
			}
		})
	);
}

// One owner, one rest at a time: a new rest replaces the one waiting.
let pending: ReturnType<typeof setTimeout> | null = null;

export function scheduleRestAlert(alert: RestAlert) {
	cancelRestAlert();
	const delay = alert.endsAt - Date.now();
	if (delay <= 0) return { scheduled: false };
	pending = setTimeout(() => {
		pending = null;
		void sendPush({ title: alert.title, body: alert.body, tag: 'rest', url: '/train/active' });
	}, delay);
	return { scheduled: true };
}

export function cancelRestAlert() {
	if (pending) clearTimeout(pending);
	pending = null;
	return { cancelled: true };
}
