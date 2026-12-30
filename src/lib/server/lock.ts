import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { RequestEvent } from '@sveltejs/kit';
import { databasePath } from '$lib/server/db';
import { idleMs, type LockRecord } from '$lib/domain/lock';

// Outside SQLite so backups, restores, and read-only assistant queries cannot access the verifier.
const path = databasePath + '.lock.json';
let record: LockRecord | null = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
const sessions = new Map<string, number>();
const cookie = 'ascend_session';
export function readLock() {
	return record;
}
export function saveLock(next: LockRecord | null) {
	writeFileSync(path + '.new', JSON.stringify(next), { mode: 0o600 });
	renameSync(path + '.new', path);
	if (next?.salt !== record?.salt) sessions.clear();
	record = next;
}
export function authorized(event: RequestEvent) {
	if (!record) return true;
	const token = event.cookies.get(cookie);
	return !!token && (sessions.get(token) ?? 0) > Date.now();
}
export function closeSession(event: RequestEvent) {
	sessions.delete(event.cookies.get(cookie) ?? '');
	event.cookies.delete(cookie, { path: '/', secure: event.url.protocol === 'https:' });
}
export function renewSession(event: RequestEvent, create = false) {
	if (!record) return;
	for (const [id, end] of sessions) if (end <= Date.now()) sessions.delete(id);
	const token = create ? randomBytes(32).toString('hex') : event.cookies.get(cookie);
	if (!token || (!create && !sessions.has(token))) return;
	sessions.set(token, Date.now() + idleMs);
	if (create)
		event.cookies.set(cookie, token, {
			path: '/',
			httpOnly: true,
			secure: event.url.protocol === 'https:',
			sameSite: 'strict'
		});
}
