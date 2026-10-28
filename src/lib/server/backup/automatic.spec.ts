import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const directory = mkdtempSync(join(tmpdir(), 'ascend-auto-backup-'));
let automatic: typeof import('./automatic');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	process.env.BACKUP_KEEP = '3';
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	automatic = await import('./automatic');
});

afterAll(() => {
	delete process.env.BACKUP_KEEP;
	rmSync(directory, { recursive: true, force: true });
});

describe('automatic backups', () => {
	it('saves a restorable backup next to the database', async () => {
		const made = await automatic.makeAutomaticBackup(new Date('2026-10-01T05:00:00Z'));
		expect(made?.name).toBe('ascend-backup-2026-10-01.json');
		expect(automatic.backupDirectory()).toBe(join(directory, 'backups'));
		const saved = JSON.parse(
			readFileSync(join(automatic.backupDirectory(), made!.name), 'utf8')
		) as { format: string; data: Record<string, unknown[]> };
		expect(saved.format).toBe('ascend');
		expect(saved.data.exercises.length).toBeGreaterThan(0);
	});

	it('keeps one backup a day and only the newest few', async () => {
		for (const day of ['2026-10-02', '2026-10-03', '2026-10-03', '2026-10-04']) {
			await automatic.makeAutomaticBackup(new Date(`${day}T05:00:00Z`));
		}
		expect((await automatic.listAutomaticBackups()).map((backup) => backup.name)).toEqual([
			'ascend-backup-2026-10-04.json',
			'ascend-backup-2026-10-03.json',
			'ascend-backup-2026-10-02.json'
		]);
		expect(readdirSync(automatic.backupDirectory()).some((name) => name.endsWith('.partial'))).toBe(
			false
		);
	});

	it('only names its own files', () => {
		expect(automatic.isBackupName('ascend-backup-2026-10-04.json')).toBe(true);
		expect(automatic.isBackupName('../ascend.db')).toBe(false);
	});
});
