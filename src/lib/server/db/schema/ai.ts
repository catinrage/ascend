import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

// Singleton row (id 'ai') holding assistant credentials. Kept out of app_settings so backups
// and the assistant's read-only database tool never see the API key or proxy credentials.
export const aiSettings = sqliteTable('ai_settings', {
	id: text('id').primaryKey(),
	apiKey: text('api_key').notNull().default(''),
	model: text('model').notNull().default(''),
	// socks5:// or socks5h:// URL, possibly with credentials. Empty means no proxy configured.
	proxyUrl: text('proxy_url').notNull().default(''),
	proxyEnabled: integer('proxy_enabled').notNull().default(0),
	updatedAt: integer('updated_at').notNull()
});

export type AiSettings = typeof aiSettings.$inferSelect;
