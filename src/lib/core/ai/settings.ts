import { eq } from 'drizzle-orm';
import { db } from '$lib/core/runtime';
import { aiSettings, type AiSettings } from '$lib/core/db/schema';

const AI_ID = 'ai';

export type AiConfig = Pick<AiSettings, 'apiKey' | 'model' | 'proxyUrl'> & {
	proxyEnabled: boolean;
};

export function getAiConfig(): AiConfig {
	const row = db.select().from(aiSettings).where(eq(aiSettings.id, AI_ID)).get();
	return {
		apiKey: row?.apiKey ?? '',
		model: row?.model ?? '',
		proxyUrl: row?.proxyUrl ?? '',
		proxyEnabled: row?.proxyEnabled === 1
	};
}

export function saveAiConfig(config: AiConfig) {
	const values = {
		apiKey: config.apiKey,
		model: config.model,
		proxyUrl: config.proxyUrl,
		proxyEnabled: config.proxyEnabled ? 1 : 0,
		updatedAt: Date.now()
	};
	db.insert(aiSettings)
		.values({ id: AI_ID, ...values })
		.onConflictDoUpdate({ target: aiSettings.id, set: values })
		.run();
}
