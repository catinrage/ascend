import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { verifySessionToken } from '$lib/server/auth/session';
import { SESSION_COOKIE } from '$lib/server/auth/session';

export const load: LayoutServerLoad = async ({ cookies }) => {
	const token = cookies.get(SESSION_COOKIE);
	const ok = await verifySessionToken(token);
	if (!ok) {
		throw redirect(303, '/unlock');
	}
	return {};
};
