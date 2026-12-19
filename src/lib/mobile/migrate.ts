import type { CoreDb } from '$lib/core/runtime';
import journal from '../../../drizzle/meta/_journal.json';

const sqlFiles = import.meta.glob('../../../drizzle/*.sql', {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

type MigrationMeta = {
	sql: string[];
	bps: boolean;
	folderMillis: number;
	hash: string;
};

async function sha256Hex(text: string): Promise<string> {
	const data = new TextEncoder().encode(text);
	const digest = await crypto.subtle.digest('SHA-256', data);
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function sqlForTag(tag: string): string {
	const expectedSuffix = `/${tag}.sql`;
	const entry = Object.entries(sqlFiles).find(([path]) => path.endsWith(expectedSuffix));
	if (!entry) {
		throw new Error(`Bundled migration file not found for tag: ${tag}`);
	}
	return entry[1];
}

export async function runBundledMigrations(db: CoreDb): Promise<void> {
	const migrations: MigrationMeta[] = [];
	for (const entry of journal.entries) {
		const raw = sqlForTag(entry.tag);
		migrations.push({
			sql: raw.split('--> statement-breakpoint'),
			bps: entry.breakpoints,
			folderMillis: entry.when,
			hash: await sha256Hex(raw)
		});
	}
	const migrator = db as unknown as {
		dialect: { migrate: (items: MigrationMeta[], session: unknown) => void };
		session: unknown;
	};
	migrator.dialect.migrate(migrations, migrator.session);
}
