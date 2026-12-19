import { z } from 'zod';
import {
	deletePushSubscriptionSchema,
	pushSubscriptionSchema,
	restAlertSchema
} from '$lib/schemas/push';
import { cancelMobileRestAlert, scheduleMobileRestAlert } from '../notifications';
import { command, query } from '../rpc.svelte';

export const getPushPublicKey = query(async () => '');
export const subscribeToPush = command(pushSubscriptionSchema, async ({ endpoint }) => ({
	endpoint
}));
export const unsubscribeFromPush = command(deletePushSubscriptionSchema, async ({ endpoint }) => ({
	endpoint
}));
export const scheduleRestAlert = command(restAlertSchema, async (input) =>
	scheduleMobileRestAlert(input)
);
export const cancelRestAlert = command(z.object({}), async () => cancelMobileRestAlert());
