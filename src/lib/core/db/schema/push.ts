import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

// Singleton row (id 'app') with the key pair that signs push messages to this owner's
// devices. Kept out of backups and the assistant's database tool, like ai_settings.
export const pushKeys = sqliteTable('push_keys', {
	id: text('id').primaryKey(),
	publicKey: text('public_key').notNull(),
	privateKey: text('private_key').notNull(),
	createdAt: integer('created_at').notNull()
});

// Devices that asked for rest alerts while the phone is locked: one row per browser.
export const pushSubscriptions = sqliteTable('push_subscriptions', {
	endpoint: text('endpoint').primaryKey(),
	p256dh: text('p256dh').notNull(),
	auth: text('auth').notNull(),
	createdAt: integer('created_at').notNull()
});
