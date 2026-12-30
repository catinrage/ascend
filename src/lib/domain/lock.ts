export type LockRecord = { salt: string; digest: string; failures: number; retryAt: number };
export type LockAction = {
	action: 'unlock' | 'set' | 'disable' | 'lock';
	code?: string;
	next?: string;
};
export const codePattern = /^[a-zA-Z0-9]{4}$/;
export const idleMs = 15 * 60_000;

async function derive(code: string, salt: string) {
	const encoder = new TextEncoder();
	const key = await crypto.subtle.importKey('raw', encoder.encode(code), 'PBKDF2', false, [
		'deriveBits'
	]);
	const bits = await crypto.subtle.deriveBits(
		{ name: 'PBKDF2', salt: encoder.encode(salt), iterations: 600000, hash: 'SHA-256' },
		key,
		256
	);
	return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

// One in-flight verification per owner. Persist the cooldown across restarts.
let verifying = false;
export async function changeLock(
	current: LockRecord | null,
	input: LockAction,
	write: (record: LockRecord | null) => void
): Promise<string | null> {
	if (verifying) return 'Try again in a moment.';
	if (input.action === 'set' && !codePattern.test(input.next ?? ''))
		return 'Use four letters or digits.';
	if (!current && input.action !== 'set') return 'No passcode has been set.';
	if (current && current.retryAt > Date.now())
		return (
			'Wait ' + Math.ceil((current.retryAt - Date.now()) / 1000) + ' seconds before trying again.'
		);
	verifying = true;
	try {
		if (current) {
			const candidate = await derive(input.code ?? '', current.salt);
			let mismatch = candidate.length ^ current.digest.length;
			for (let i = 0; i < candidate.length; i++)
				mismatch |= candidate.charCodeAt(i) ^ current.digest.charCodeAt(i);
			if (mismatch) {
				const failures = current.failures + 1;
				const delay = failures < 5 ? 0 : Math.min(900, 30 * 2 ** (failures - 5));
				write({ ...current, failures, retryAt: Date.now() + delay * 1000 });
				return delay
					? 'Incorrect passcode. Try again in ' + delay + ' seconds.'
					: 'Incorrect passcode.';
			}
		}
		if (input.action === 'set') {
			const salt = crypto.randomUUID();
			write({ salt, digest: await derive(input.next!, salt), failures: 0, retryAt: 0 });
		} else if (input.action === 'disable') write(null);
		else if (current) write({ ...current, failures: 0, retryAt: 0 });
		return null;
	} finally {
		verifying = false;
	}
}
