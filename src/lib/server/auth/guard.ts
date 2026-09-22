import { error } from '@sveltejs/kit';
import type { Cookies } from '@sveltejs/kit';
import { SESSION_COOKIE, verifySessionToken } from './session';

export async function requireUnlocked(cookies: Cookies): Promise<void> {
	const token = cookies.get(SESSION_COOKIE);
	const ok = await verifySessionToken(token);
	if (!ok) {
		throw error(401, 'Locked');
	}
}
