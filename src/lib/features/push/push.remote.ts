import { command, query } from '$app/server';
import { z } from 'zod';
import {
	deletePushSubscriptionSchema,
	pushSubscriptionSchema,
	restAlertSchema
} from '$lib/schemas/push';
import * as push from '$lib/server/push/service';

export const getPushPublicKey = query(async () => push.getPushPublicKey());
export const subscribeToPush = command(pushSubscriptionSchema, async (input) =>
	push.savePushSubscription(input)
);
export const unsubscribeFromPush = command(deletePushSubscriptionSchema, async (input) =>
	push.deletePushSubscription(input.endpoint)
);
export const scheduleRestAlert = command(restAlertSchema, async (input) =>
	push.scheduleRestAlert(input)
);
export const cancelRestAlert = command(z.object({}), async () => push.cancelRestAlert());
