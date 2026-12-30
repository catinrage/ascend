import { json, type RequestEvent } from '@sveltejs/kit';
import { z } from 'zod';
import { authorized, closeSession, readLock, renewSession, saveLock } from '$lib/server/lock';
import { changeLock, codePattern } from '$lib/domain/lock';

const schema = z.object({
	action: z.enum(['unlock', 'lock', 'disable', 'set']),
	code: z.string().regex(codePattern).optional(),
	next: z.string().regex(codePattern).optional()
});
function status(event: RequestEvent, error?: string | null) {
	return json(
		{ enabled: !!readLock(), locked: !authorized(event), error },
		{ headers: { 'cache-control': 'no-store' } }
	);
}
export function GET(event: RequestEvent) {
	if (event.request.headers.get('x-ascend-active') === '1') renewSession(event);
	return status(event);
}
export async function POST(event: RequestEvent) {
	const { request } = event;
	if (
		request.headers.get('x-ascend-lock') !== '1' ||
		request.headers.get('content-type') !== 'application/json'
	)
		return new Response(null, { status: 403 });
	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return status(event, 'Use four letters or digits.');
	const input = parsed.data;
	if (input.action === 'lock') {
		closeSession(event);
		return status(event);
	}
	if (input.action !== 'unlock' && !authorized(event)) return status(event, 'Unlock first.');
	const error = await changeLock(readLock(), input, saveLock);
	if (!error) {
		if (input.action === 'disable') closeSession(event);
		else renewSession(event, true);
	}
	return status(event, error);
}
