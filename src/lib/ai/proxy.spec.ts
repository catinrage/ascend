import { describe, expect, it } from 'vitest';
import { joinProxy, splitProxy } from './proxy';

const fields = {
	host: '10.0.0.5',
	port: '1080',
	username: '',
	password: '',
	protocol: 'socks5:' as const
};

describe('SOCKS5 proxy fields', () => {
	it('round-trips a URL with credentials that need encoding', () => {
		const url = joinProxy({ ...fields, username: 'me', password: 'p@ss:w/rd' });

		expect(url).toBe('socks5://me:p%40ss%3Aw%2Frd@10.0.0.5:1080');
		expect(splitProxy(url)).toEqual({ ...fields, username: 'me', password: 'p@ss:w/rd' });
	});

	it('keeps socks5h so DNS resolves through the proxy', () => {
		expect(joinProxy({ ...fields, protocol: 'socks5h:' })).toBe('socks5h://10.0.0.5:1080');
	});

	it('brackets IPv6 hosts', () => {
		expect(joinProxy({ ...fields, host: '::1' })).toBe('socks5://[::1]:1080');
		expect(splitProxy('socks5://[::1]:1080').host).toBe('::1');
	});

	it('treats an empty host as no proxy', () => {
		expect(joinProxy({ ...fields, host: '' })).toBe('');
		expect(splitProxy('')).toEqual({ ...fields, host: '' });
	});

	it('rejects malformed input', () => {
		expect(() => joinProxy({ ...fields, host: 'socks5://10.0.0.5' })).toThrow(/without a scheme/);
		expect(() => joinProxy({ ...fields, port: '70000' })).toThrow(/between 1 and 65535/);
		expect(() => joinProxy({ ...fields, password: 'secret' })).toThrow(/username/);
	});
});
