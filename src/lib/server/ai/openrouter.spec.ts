import { APICallError } from 'ai';
import { describe, expect, it } from 'vitest';
import { describeNetworkError } from './openrouter';

const viaProxy = {
	apiKey: '',
	model: '',
	proxyUrl: 'socks5://me:pw@10.0.0.5:1080',
	proxyEnabled: true
};
const failed = (cause: string) => new TypeError('fetch failed', { cause: new Error(cause) });

describe('describeNetworkError', () => {
	it('explains proxy problems in plain words', () => {
		expect(describeNetworkError(failed('Authentication failed'), viaProxy)).toBe(
			'The SOCKS5 proxy rejected the username or password.'
		);
		expect(describeNetworkError(failed('connect ECONNREFUSED 10.0.0.5:1080'), viaProxy)).toBe(
			'Could not connect to the SOCKS5 proxy at 10.0.0.5:1080.'
		);
	});

	it('translates OpenRouter API errors from a chat', () => {
		const rejected = new APICallError({
			message: 'User not found.',
			url: 'https://openrouter.ai/api/v1/chat/completions',
			requestBodyValues: {},
			statusCode: 401
		});
		expect(describeNetworkError(rejected, viaProxy)).toBe('OpenRouter rejected the API key.');
	});

	it('names the route when OpenRouter itself is unreachable', () => {
		expect(
			describeNetworkError(failed('getaddrinfo EAI_AGAIN openrouter.ai'), {
				...viaProxy,
				proxyEnabled: false
			})
		).toBe('Could not reach OpenRouter directly (getaddrinfo EAI_AGAIN openrouter.ai).');
	});
});
