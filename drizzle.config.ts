import { defineConfig } from 'drizzle-kit';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

export default defineConfig({
	schema: './src/lib/server/db/schema',
	out: './drizzle',
	dbCredentials: { url: process.env.DATABASE_URL ?? 'data/ascend.db' },
	verbose: true,
	strict: true,
	dialect: 'sqlite'
});
