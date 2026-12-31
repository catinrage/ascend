import { changeLock, type LockAction, type LockRecord } from '$lib/domain/lock';
import { publishWidget } from './habit-widget.svelte';

const key = 'ascend.device.passcode';
export const lock = $state({ ready: false, enabled: false, locked: true, problem: '' });
let generation = 0;
export async function access(input?: LockAction, active = false) {
	const request = ++generation;
	let result: { enabled: boolean; locked: boolean; error?: string | null };
	if (__ASCEND_LOCAL_DB__) {
		let current = JSON.parse(localStorage.getItem(key) ?? 'null') as LockRecord | null;
		let error: string | null = null;
		if (input && input.action !== 'lock') {
			error = await changeLock(current, input, (next) => {
				localStorage.setItem(key, JSON.stringify(next));
				current = next;
			});
		}
		result = {
			enabled: !!current,
			locked: !!current && (input?.action === 'lock' || (!input || error ? lock.locked : false)),
			error
		};
	} else {
		const response = await fetch(
			'/api/lock',
			input
				? {
						method: 'POST',
						headers: { 'content-type': 'application/json', 'x-ascend-lock': '1' },
						body: JSON.stringify(input)
					}
				: { cache: 'no-store', headers: active ? { 'x-ascend-active': '1' } : {} }
		);
		if (!response.ok) throw new Error('Could not reach the lock service.');
		result = await response.json();
	}
	if (request === generation) {
		lock.ready = true;
		lock.problem = '';
		lock.enabled = result.enabled;
		lock.locked = result.locked;
	}
	if (result.error) throw new Error(result.error);
	if (input && (input.action === 'set' || input.action === 'disable' || input.action === 'lock')) {
		localStorage.setItem('ascend.lock-change', String(Date.now()));
		if (__ASCEND_LOCAL_DB__) {
			// Remove cached names immediately, even if the app locks before the debounced refresh.
			if (lock.enabled) await publishWidget([], '', true);
			window.dispatchEvent(new Event('ascend-data-changed'));
		}
	}
}
export async function lockNow() {
	lock.locked = true;
	try {
		await access({ action: 'lock' });
	} catch {
		lock.problem = 'Could not contact Ascend. Reconnect to lock your web session.';
	}
}
