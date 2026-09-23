import { APICallError } from 'ai';
import { OPENROUTER_ORIGIN, activeProxy, routeLabel, withTransport } from './transport';
import type { CatalogModel } from '$lib/ai/catalog';
import type { AiConfig } from './settings';

type OpenRouterModel = {
	id: string;
	name: string;
	context_length: number;
	pricing: { prompt: string; completion: string };
	architecture?: { output_modalities?: string[] };
	supported_parameters?: string[];
};

const CATALOG_TIMEOUT_MS = 20_000;
const MODEL_TEST_TIMEOUT_MS = 45_000;

/** OpenRouter's text models, sorted by name. The catalog endpoint does not need an API key. */
export async function listModels(config: AiConfig): Promise<CatalogModel[]> {
	return withTransport(config, async (fetcher) => {
		const response = await fetcher(`${OPENROUTER_ORIGIN}/api/v1/models`, {
			signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS)
		});
		if (!response.ok) throw new Error(`OpenRouter model list returned HTTP ${response.status}.`);
		const body = (await response.json()) as { data: OpenRouterModel[] };
		return body.data
			.filter(
				(model) =>
					!model.architecture?.output_modalities ||
					model.architecture.output_modalities.includes('text')
			)
			.map((model) => ({
				id: model.id,
				name: model.name,
				context: model.context_length,
				input: Number(model.pricing.prompt) * 1e6,
				output: Number(model.pricing.completion) * 1e6,
				tools: model.supported_parameters?.includes('tools') ?? false
			}))
			.sort((a, b) => a.name.localeCompare(b.name));
	});
}

/** Reaches OpenRouter through the configured route; proves the proxy works without spending credit. */
export async function testRoute(config: AiConfig) {
	const started = Date.now();
	const models = await listModels(config);
	return `OpenRouter reached via ${routeLabel(config)} in ${Date.now() - started} ms · ${models.length} models available.`;
}

/** Sends one tiny completion with the key and model. Makes a small billable request. */
export async function testModel(config: AiConfig) {
	if (!config.apiKey) throw new Error('Enter an OpenRouter API key first.');
	if (!config.model) throw new Error('Choose a model first.');
	const started = Date.now();
	await withTransport(config, async (fetcher) => {
		const response = await fetcher(`${OPENROUTER_ORIGIN}/api/v1/chat/completions`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({
				model: config.model,
				messages: [{ role: 'user', content: 'Reply with OK.' }],
				max_tokens: 16
			}),
			signal: AbortSignal.timeout(MODEL_TEST_TIMEOUT_MS)
		});
		if (!response.ok) throw new Error(await describeFailure(response));
		await response.json();
	});
	return `${config.model} responded via ${routeLabel(config)} in ${Date.now() - started} ms.`;
}

async function describeFailure(response: Response) {
	const reason = await response
		.json()
		.then((body: { error?: { message?: string } }) => body.error?.message)
		.catch(() => undefined);
	if (response.status === 401) return 'OpenRouter rejected the API key.';
	if (response.status === 402) return 'The OpenRouter account has no credit left.';
	return `OpenRouter returned HTTP ${response.status}${reason ? `: ${reason}` : '.'}`;
}

/** A readable reason for a network-level failure, e.g. an unreachable proxy. */
export function describeNetworkError(error: unknown, config: AiConfig) {
	if (APICallError.isInstance(error)) {
		if (error.statusCode === 401) return 'OpenRouter rejected the API key.';
		if (error.statusCode === 402) return 'The OpenRouter account has no credit left.';
		if (error.statusCode === 404) return `OpenRouter does not offer ${config.model} any more.`;
	}
	const message = error instanceof Error ? error.message : String(error);
	const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : '';
	const detail = `${message} ${cause}`;
	const proxy = activeProxy(config);
	if (proxy) {
		const { hostname, port } = new URL(proxy);
		if (/authentication failed/i.test(detail)) {
			return 'The SOCKS5 proxy rejected the username or password.';
		}
		if (/ECONNREFUSED|EHOSTUNREACH|ENOTFOUND|ETIMEDOUT|connect/i.test(cause)) {
			return `Could not connect to the SOCKS5 proxy at ${hostname}:${port}.`;
		}
	}
	const via = proxy ? 'through the SOCKS5 proxy' : 'directly';
	if (/timeout|timed out|aborted/i.test(detail)) return `Timed out reaching OpenRouter ${via}.`;
	if (/fetch failed/i.test(message))
		return `Could not reach OpenRouter ${via}${cause ? ` (${cause})` : ''}.`;
	return message;
}
