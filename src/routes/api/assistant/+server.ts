import { error } from '@sveltejs/kit';
import { validateUIMessages } from 'ai';
import { streamAssistantReply } from '$lib/server/ai/assistant';
import { getAiConfig } from '$lib/server/ai/settings';
import type { RequestHandler } from './$types';

const MAX_MESSAGES = 200;

export const POST: RequestHandler = async ({ request }) => {
	const config = getAiConfig();
	if (!config.apiKey || !config.model) {
		error(400, 'Add an OpenRouter API key and choose a model in Settings first.');
	}
	const body = (await request.json().catch(() => null)) as { messages?: unknown } | null;
	if (!Array.isArray(body?.messages) || body.messages.length > MAX_MESSAGES) {
		error(400, 'Invalid chat request.');
	}
	const messages = await validateUIMessages({ messages: body.messages }).catch(() =>
		error(400, 'Invalid chat messages.')
	);
	return streamAssistantReply(config, messages, request.signal);
};
