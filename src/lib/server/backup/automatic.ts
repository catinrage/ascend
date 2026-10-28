// Daily backups made by the server on its own, so years of history survive a broken disk
// or a bad restore even if nobody remembers to export. Each one is the same JSON as the
// manual export (photos included), so Settings → Restore from backup reads it back.

import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { env } from '$env/dynamic/private';
import { databasePath } from '$lib/server/db';
import { exportBackup } from './service';

const DAY_MS = 86_400_000;
const CHECK_EVERY_MS = 60 * 60 * 1000;
const DEFAULT_KEEP = 14;
const NAME = /^ascend-backup-(\d{4}-\d{2}-\d{2})\.json$/;

// process.env wins so a test (or container) can override the value loaded from .env.
const setting = (name: string) => process.env[name] ?? env[name];

export type AutomaticBackup = { name: string; sizeBytes: number; createdAt: number };

/** BACKUP_DIR, or a backups folder next to the database (inside the Docker volume). */
export function backupDirectory() {
	return resolve(setting('BACKUP_DIR') || join(dirname(databasePath), 'backups'));
}

/** How many daily backups to keep; BACKUP_KEEP overrides it. */
function keepCount() {
	const value = Number(setting('BACKUP_KEEP'));
	return Number.isInteger(value) && value > 0 ? value : DEFAULT_KEEP;
}

export function isBackupName(name: string) {
	return NAME.test(name);
}

export async function listAutomaticBackups(): Promise<AutomaticBackup[]> {
	const directory = backupDirectory();
	const names = await readdir(directory).catch(() => [] as string[]);
	const backups = await Promise.all(
		names.filter(isBackupName).map(async (name) => {
			const info = await stat(join(directory, name));
			return { name, sizeBytes: info.size, createdAt: info.mtimeMs };
		})
	);
	return backups.sort((a, b) => b.name.localeCompare(a.name));
}

/** Writes today's backup (replacing one made earlier today) and drops the oldest. */
export async function makeAutomaticBackup(now = new Date()) {
	const directory = backupDirectory();
	await mkdir(directory, { recursive: true });
	const name = `ascend-backup-${now.toISOString().slice(0, 10)}.json`;
	const path = join(directory, name);
	// Written beside the old file first, so a crash mid-write never leaves a broken backup.
	await writeFile(`${path}.partial`, JSON.stringify(await exportBackup()));
	await rename(`${path}.partial`, path);
	const backups = await listAutomaticBackups();
	await Promise.all(
		backups.slice(keepCount()).map((backup) => rm(join(directory, backup.name), { force: true }))
	);
	return backups.find((backup) => backup.name === name) ?? null;
}

let timer: ReturnType<typeof setInterval> | null = null;

async function backUpIfDue() {
	const [latest] = await listAutomaticBackups();
	if (latest && Date.now() - latest.createdAt < DAY_MS) return;
	try {
		const made = await makeAutomaticBackup();
		if (made) console.info(`[backup] saved ${made.name}`);
	} catch (error) {
		console.error('[backup] automatic backup failed', error);
	}
}

/** Checks hourly and backs up once the last backup is a day old. BACKUP_AUTOMATIC=off stops it. */
export function startAutomaticBackups() {
	if (timer || setting('BACKUP_AUTOMATIC') === 'off' || process.env.VITEST) return;
	void backUpIfDue();
	timer = setInterval(() => void backUpIfDue(), CHECK_EVERY_MS);
	timer.unref?.();
}
