// SOCKS5 proxy settings travel as separate form fields but are stored as one URL.
// Shared by the settings form (validation before saving) and the server (the actual route).
import { z } from 'zod';

export const proxyFieldsSchema = z.object({
	host: z.string().trim().max(253),
	port: z.string().trim().max(5),
	username: z.string().max(255),
	password: z.string().max(255),
	protocol: z.enum(['socks5:', 'socks5h:']).default('socks5:')
});

export type ProxyFields = z.infer<typeof proxyFieldsSchema>;

export function splitProxy(proxy: string): ProxyFields {
	if (!proxy) return { host: '', port: '1080', username: '', password: '', protocol: 'socks5:' };
	const url = new URL(proxy);
	return {
		host: url.hostname.replace(/^\[|\]$/g, ''),
		port: url.port,
		username: decodeURIComponent(url.username),
		password: decodeURIComponent(url.password),
		protocol: url.protocol === 'socks5h:' ? 'socks5h:' : 'socks5:'
	};
}

/** Builds the stored proxy URL, or '' when no host is set. Throws a readable message when invalid. */
export function joinProxy(fields: ProxyFields): string {
	const proxy = proxyFieldsSchema.parse(fields);
	if (!proxy.host) return '';
	if (/[\s/@?#\\]/.test(proxy.host)) {
		throw new Error('Enter the proxy host or IP address without a scheme or path.');
	}
	if (!/^\d+$/.test(proxy.port) || Number(proxy.port) < 1 || Number(proxy.port) > 65535) {
		throw new Error('Proxy port must be between 1 and 65535.');
	}
	if (proxy.password && !proxy.username) {
		throw new Error('Enter a proxy username when using a password.');
	}
	const host = proxy.host.replace(/^\[|\]$/g, '');
	let url: URL;
	try {
		url = new URL(
			`${proxy.protocol}//${host.includes(':') ? `[${host}]` : host}:${Number(proxy.port)}`
		);
	} catch {
		throw new Error('Enter a valid proxy host name or IP address.');
	}
	url.username = encodeURIComponent(proxy.username);
	url.password = encodeURIComponent(proxy.password);
	return url.toString();
}
