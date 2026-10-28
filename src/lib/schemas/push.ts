import { z } from 'zod';

export const pushSubscriptionSchema = z.object({
	endpoint: z.url().max(2000),
	keys: z.object({
		p256dh: z.string().min(1).max(200),
		auth: z.string().min(1).max(100)
	})
});

export const deletePushSubscriptionSchema = z.object({ endpoint: z.url().max(2000) });

export const restAlertSchema = z.object({
	endsAt: z.number().int().positive(),
	title: z.string().trim().min(1).max(80),
	body: z.string().trim().max(200)
});
