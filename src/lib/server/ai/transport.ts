// Every request to OpenRouter goes through here: through the SOCKS5 proxy when it is enabled,
// directly otherwise, and never to any other host.
import { Agent, Socks5ProxyAgent, fetch as undiciFetch } from 'undici';
import type { AiConfig } from './settings';

export const OPENROUTER_ORIGIN = 'https://openrouter.ai';
const REQUEST_TIMEOUT_MS = 120_000;

/** The proxy actually in use: a saved proxy that is switched off is not used. */
export const activeProxy = (config: Pick<AiConfig, 'proxyUrl' | 'proxyEnabled'>) =>
	config.proxyEnabled ? config.proxyUrl : '';

export function routeLabel(config: Pick<AiConfig, 'proxyUrl' | 'proxyEnabled'>) {
	const proxy = activeProxy(config);
	if (!proxy) return 'direct connection';
	const url = new URL(proxy);
	return `SOCKS5 ${url.hostname}:${url.port}${url.username ? ' (authenticated)' : ''}`;
}

export function validateProxy(proxy: string) {
	if (!proxy) return;
	const url = new URL(proxy);
	if (!['socks5:', 'socks5h:'].includes(url.protocol) || !url.hostname || !url.port) {
		throw new Error('Use socks5://host:port or socks5h://host:port.');
	}
}

export type Transport = { fetch: typeof fetch; close: () => Promise<void> };

/** Opens a transport for a long-lived request (such as a stream). The caller must close it. */
export function openTransport(config: Pick<AiConfig, 'proxyUrl' | 'proxyEnabled'>): Transport {
	const proxy = activeProxy(config);
	validateProxy(proxy);
	// undici resolves DNS through the proxy for both schemes; socks5h is kept for familiarity.
	const dispatcher = proxy
		? new Socks5ProxyAgent(proxy.replace('socks5h:', 'socks5:'))
		: new Agent();
	const guardedFetch: typeof fetch = async (input, init) => {
		const url = input instanceof Request ? input.url : String(input);
		if (new URL(url).origin !== OPENROUTER_ORIGIN) throw new Error('Unexpected provider host.');
		return (await undiciFetch(url, {
			...init,
			dispatcher,
			redirect: 'error',
			signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS)
		} as Parameters<typeof undiciFetch>[1])) as unknown as Response;
	};
	let closed = false;
	return {
		fetch: guardedFetch,
		close: async () => {
			if (closed) return;
			closed = true;
			await dispatcher.close();
		}
	};
}

export async function withTransport<T>(
	config: Pick<AiConfig, 'proxyUrl' | 'proxyEnabled'>,
	run: (fetcher: typeof fetch) => Promise<T>
) {
	const transport = openTransport(config);
	try {
		return await run(transport.fetch);
	} finally {
		await transport.close();
	}
}
