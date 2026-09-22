import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

// Format: scrypt$16384$8$1$<saltHex>$<hashHex>
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

export async function hashPin(pin: string): Promise<string> {
	if (!/^\d{4}$/.test(pin)) throw new Error('PIN must be exactly 4 digits');
	const salt = randomBytes(16);
	const derived = scryptSync(pin, salt, KEYLEN, { N, r: R, p: P });
	return `scrypt$${N}$${R}$${P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
	try {
		const parts = stored.split('$');
		if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
		const n = Number(parts[1]);
		const r = Number(parts[2]);
		const p = Number(parts[3]);
		const salt = Buffer.from(parts[4], 'hex');
		const expected = Buffer.from(parts[5], 'hex');
		if (salt.length !== 16 || expected.length !== KEYLEN) return false;
		const derived = scryptSync(pin, salt, KEYLEN, { N: n, r, p });
		if (derived.length !== expected.length) return false;
		return timingSafeEqual(derived, expected);
	} catch {
		return false;
	}
}
