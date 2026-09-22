import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

// Server-side session tokens (HttpOnly cookie references these rows).
// tokenHash is SHA-256 of the random token; raw token never stored.
export const appSessions = sqliteTable('app_sessions', {
	id: text('id').primaryKey(),
	tokenHash: text('token_hash').notNull().unique(),
	createdAt: integer('created_at').notNull(),
	expiresAt: integer('expires_at').notNull(),
	lastSeenAt: integer('last_seen_at').notNull()
});

// Brute-force protection log. Every PIN attempt is recorded.
export const pinAttempts = sqliteTable('pin_attempts', {
	id: text('id').primaryKey(),
	attemptedAt: integer('attempted_at').notNull(),
	success: integer('success').notNull().default(0)
});

export type AppSession = typeof appSessions.$inferSelect;
export type NewAppSession = typeof appSessions.$inferInsert;
