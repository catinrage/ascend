import { createHash, randomBytes } from 'node:crypto';
import { and, desc, eq, gt, lt } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { appSessions, pinAttempts } from '$lib/server/db/schema';

export const SESSION_COOKIE = 'ascend_session';
const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

export function hashToken(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}

export async function createSession(): Promise<{ token: string; expiresAt: number }> {
	const token = randomBytes(32).toString('hex');
	const now = Date.now();
	const expiresAt = now + SESSION_TTL_MS;
	await db.insert(appSessions).values({
		id: crypto.randomUUID(),
		tokenHash: hashToken(token),
		createdAt: now,
		expiresAt,
		lastSeenAt: now
	});
	return { token, expiresAt };
}

export async function verifySessionToken(token: string | undefined | null): Promise<boolean> {
	if (!token) return false;
	const rows = await db
		.select()
		.from(appSessions)
		.where(eq(appSessions.tokenHash, hashToken(token)));
	const session = rows[0];
	if (!session) return false;
	if (session.expiresAt <= Date.now()) {
		await db.delete(appSessions).where(eq(appSessions.id, session.id));
		return false;
	}
	await db
		.update(appSessions)
		.set({ lastSeenAt: Date.now() })
		.where(eq(appSessions.id, session.id));
	return true;
}

export async function destroySession(token: string | undefined | null): Promise<void> {
	if (!token) return;
	await db.delete(appSessions).where(eq(appSessions.tokenHash, hashToken(token)));
}

export async function recordAttempt(success: boolean): Promise<void> {
	await db.insert(pinAttempts).values({
		id: crypto.randomUUID(),
		attemptedAt: Date.now(),
		success: success ? 1 : 0
	});
	// Prune entries older than 24h to keep table small
	const cutoff = Date.now() - 24 * 3600 * 1000;
	await db.delete(pinAttempts).where(lt(pinAttempts.attemptedAt, cutoff));
}

export async function lockoutRemainingMs(now = Date.now()): Promise<number> {
	const windowStart = now - 15 * 60 * 1000;
	const recent = await db
		.select()
		.from(pinAttempts)
		.where(and(gt(pinAttempts.attemptedAt, windowStart), eq(pinAttempts.success, 0)))
		.orderBy(desc(pinAttempts.attemptedAt));
	const failures = recent.length;
	if (failures < 5) return 0;
	const lastAttempt = recent[0]?.attemptedAt ?? now;
	if (failures >= 10) {
		const waitUntil = lastAttempt + 10 * 60 * 1000;
		return Math.max(0, waitUntil - now);
	}
	if (failures >= 8) {
		const waitUntil = lastAttempt + 2 * 60 * 1000;
		return Math.max(0, waitUntil - now);
	}
	const waitUntil = lastAttempt + 30 * 1000;
	return Math.max(0, waitUntil - now);
}
