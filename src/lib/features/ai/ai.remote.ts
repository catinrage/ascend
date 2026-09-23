import { command, query } from '$app/server';
import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { joinProxy, proxyFieldsSchema, splitProxy } from '$lib/ai/proxy';
import { describeNetworkError, listModels, testModel, testRoute } from '$lib/server/ai/openrouter';
import { getAiConfig, saveAiConfig, type AiConfig } from '$lib/server/ai/settings';
import { validateProxy } from '$lib/server/ai/transport';

/** Settings for the form. The API key never leaves the server; only whether one is saved. */
export const getAiSettings = query(async () => {
	const config = getAiConfig();
	return {
		model: config.model,
		proxy: splitProxy(config.proxyUrl),
		proxyEnabled: config.proxyEnabled,
		hasKey: config.apiKey.length > 0,
		keyHint: config.apiKey ? config.apiKey.slice(-4) : ''
	};
});

const formSchema = z.object({
	apiKey: z.string().trim().max(500).optional(),
	model: z.string().trim().max(200),
	proxy: proxyFieldsSchema,
	proxyEnabled: z.boolean()
});

/** The unsaved form merged over saved settings; a blank key field keeps the saved key. */
function configFromForm(form: z.infer<typeof formSchema>): AiConfig {
	let proxyUrl: string;
	try {
		proxyUrl = joinProxy(form.proxy);
		validateProxy(proxyUrl);
	} catch (cause) {
		error(400, cause instanceof Error ? cause.message : 'Invalid proxy settings.');
	}
	if (form.proxyEnabled && !proxyUrl) error(400, 'Enter the proxy host, or switch the proxy off.');
	const saved = getAiConfig();
	return {
		apiKey: form.apiKey || saved.apiKey,
		model: form.model,
		proxyUrl,
		proxyEnabled: form.proxyEnabled
	};
}

export const saveAiSettings = command(
	formSchema.extend({ clearKey: z.boolean().default(false) }),
	async (form) => {
		const config = configFromForm(form);
		saveAiConfig({ ...config, apiKey: form.clearKey ? '' : config.apiKey });
		return { saved: true };
	}
);

export const getModelCatalog = command(formSchema, async (form) => {
	const config = configFromForm(form);
	try {
		return await listModels(config);
	} catch (cause) {
		error(502, `Could not load models: ${describeNetworkError(cause, config)}`);
	}
});

export const testAiConnection = command(
	formSchema.extend({ target: z.enum(['proxy', 'model']) }),
	async ({ target, ...form }) => {
		const config = configFromForm(form);
		try {
			return { message: target === 'proxy' ? await testRoute(config) : await testModel(config) };
		} catch (cause) {
			error(502, describeNetworkError(cause, config));
		}
	}
);
