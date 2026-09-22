import { command, query } from '$app/server';
import { getRequestEvent } from '$app/server';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { appSettings } from '$lib/server/db/schema';
import { hashPin, verifyPin } from '$lib/server/auth/pin';
import {
	SESSION_COOKIE,
	createSession,
	destroySession,
	lockoutRemainingMs,
	recordAttempt,
	verifySessionToken
} from '$lib/server/auth/session';
import { getAppSettings } from '$lib/server/auth/init';
import { changePinSchema, unlockSchema } from '$lib/schemas/auth';

export const getLockStatus = query(async () => {
	const { cookies } = getRequestEvent();
	const token = cookies.get(SESSION_COOKIE);
	const unlocked = await verifySessionToken(token);
	return { unlocked };
});

export const unlock = command(unlockSchema, async ({ pin }) => {
	const { cookies } = getRequestEvent();
	const lockedMs = await lockoutRemainingMs();
	if (lockedMs > 0) {
		const secs = Math.ceil(lockedMs / 1000);
		throw new Error(`Too many attempts. Try again in ${secs}s.`);
	}
	const settings = await getAppSettings();
	const ok = await verifyPin(pin, settings.pinHash);
	await recordAttempt(ok);
	if (!ok) {
		throw new Error('Incorrect PIN');
	}
	const { token, expiresAt } = await createSession();
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: process.env.NODE_ENV === 'production',
		maxAge: Math.floor((expiresAt - Date.now()) / 1000)
	});
	return { ok: true };
});

export const lock = command(async () => {
	const { cookies } = getRequestEvent();
	const token = cookies.get(SESSION_COOKIE);
	await destroySession(token);
	cookies.delete(SESSION_COOKIE, { path: '/' });
	return { ok: true };
});

export const changePin = command(changePinSchema, async ({ currentPin, newPin }) => {
	const { cookies } = getRequestEvent();
	const token = cookies.get(SESSION_COOKIE);
	const ok = await verifySessionToken(token);
	if (!ok) throw new Error('Locked');
	const settings = await getAppSettings();
	const valid = await verifyPin(currentPin, settings.pinHash);
	if (!valid) throw new Error('Current PIN is incorrect');
	await db
		.update(appSettings)
		.set({ pinHash: await hashPin(newPin), updatedAt: Date.now() })
		.where(eq(appSettings.id, settings.id));
	return { ok: true };
});

export const getSettings = query(async () => {
	const { cookies } = getRequestEvent();
	const token = cookies.get(SESSION_COOKIE);
	const ok = await verifySessionToken(token);
	if (!ok) throw new Error('Locked');
	const settings = await getAppSettings();
	return Object.fromEntries(Object.entries(settings).filter(([key]) => key !== 'pinHash'));
});
