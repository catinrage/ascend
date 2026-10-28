import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const sendNotification = vi.fn(async () => ({}));
vi.mock('web-push', async (original) => {
	const actual = await original<{ default: Record<string, unknown> }>();
	return { ...actual, default: { ...actual.default, sendNotification } };
});

const directory = mkdtempSync(join(tmpdir(), 'ascend-push-'));
let push: typeof import('./service');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	push = await import('./service');
});

afterAll(() => {
	vi.useRealTimers();
	rmSync(directory, { recursive: true, force: true });
});

const subscription = {
	endpoint: 'https://push.example.com/device-1',
	keys: {
		p256dh:
			'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
		auth: 'tBHItJI5svbpez7KI4CCXg'
	}
};

describe('rest alerts', () => {
	it('keeps one signing key pair', () => {
		expect(push.getPushPublicKey()).toBe(push.getPushPublicKey());
	});

	it('sends the alert when the rest ends, and only the latest rest', async () => {
		vi.useFakeTimers();
		push.savePushSubscription(subscription);
		push.savePushSubscription(subscription);
		expect(push.countPushSubscriptions()).toBe(1);

		push.scheduleRestAlert({ endsAt: Date.now() + 60_000, title: 'Rest is over', body: 'Go' });
		push.scheduleRestAlert({ endsAt: Date.now() + 90_000, title: 'Rest is over', body: 'Go' });
		await vi.advanceTimersByTimeAsync(60_000);
		expect(sendNotification).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(30_000);
		expect(sendNotification).toHaveBeenCalledTimes(1);
	});

	it('sends nothing for a skipped rest', async () => {
		sendNotification.mockClear();
		push.scheduleRestAlert({ endsAt: Date.now() + 30_000, title: 'Rest is over', body: 'Go' });
		push.cancelRestAlert();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(sendNotification).not.toHaveBeenCalled();
	});
});
