import { z } from 'zod';
import { joinProxy, proxyFieldsSchema, splitProxy } from '$lib/ai/proxy';
import { getAiConfig, saveAiConfig, type AiConfig } from '$lib/core/ai/settings';
import { UserError } from '$lib/core/errors';
import { describeMobileNetworkError, listMobileModels, testMobileModel } from '../ai';
import { command, query } from '../rpc.svelte';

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

function configFromForm(form: z.infer<typeof formSchema>): AiConfig {
	let proxyUrl = '';
	try {
		proxyUrl = joinProxy(form.proxy);
	} catch (cause) {
		throw new UserError(cause instanceof Error ? cause.message : 'Invalid proxy settings.');
	}
	if (form.proxyEnabled) {
		throw new UserError(
			'In the mobile app, OpenRouter uses your phone’s connection or active VPN directly. Turn off SOCKS5 proxy.'
		);
	}
	const saved = getAiConfig();
	return {
		apiKey: form.apiKey || saved.apiKey,
		model: form.model,
		proxyUrl,
		proxyEnabled: false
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
		return await listMobileModels(config);
	} catch (cause) {
		throw new UserError(`Could not load models: ${describeMobileNetworkError(cause, config)}`);
	}
});

export const testAiConnection = command(
	formSchema.extend({ target: z.enum(['proxy', 'model']) }),
	async ({ target, ...form }) => {
		const config = configFromForm(form);
		if (target === 'proxy') {
			throw new UserError(
				'SOCKS5 proxy is not used in the mobile app. Use your phone’s VPN instead.'
			);
		}
		try {
			return { message: await testMobileModel(config) };
		} catch (cause) {
			throw new UserError(describeMobileNetworkError(cause, config));
		}
	}
);
