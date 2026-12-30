import { it, expect } from 'vitest';
import { changeLock, codePattern, type LockRecord } from './lock';

it('accepts exactly four letters or digits', () => {
	for (const code of ['abcd', '0234', 'Af77']) expect(codePattern.test(code)).toBe(true);
	for (const code of ['abcd1', 'abc', '123!', '']) expect(codePattern.test(code)).toBe(false);
});
it('requires the current passcode, delays retries, rotates the salt and supports removal', async () => {
	const store: { value: LockRecord | null } = { value: null };
	const write = (record: LockRecord | null) => {
		store.value = record;
	};
	expect(await changeLock(null, { action: 'set', next: 'T0p1' }, write)).toBeNull();
	const original = store.value!;
	expect(JSON.stringify(original)).not.toContain('T0p1');
	expect(
		await changeLock({ ...original, failures: 4 }, { action: 'disable', code: 't0p1' }, write)
	).toContain('30 seconds');
	expect(await changeLock(store.value, { action: 'unlock', code: 'T0p1' }, write)).toContain(
		'Wait'
	);
	expect(
		await changeLock(original, { action: 'set', code: 'T0p1', next: '9456' }, write)
	).toBeNull();
	expect(store.value!.salt).not.toEqual(original.salt);
	expect(await changeLock(store.value, { action: 'disable', code: '9456' }, write)).toBeNull();
	expect(store.value).toBeNull();
});
