import { dirname, join, resolve } from 'node:path';
import { env } from '$env/dynamic/private';
import { databasePath } from '$lib/server/db';
import {
	backUpIfDue,
	isBackupName,
	listAutomaticBackups,
	makeAutomaticBackup,
	readAutomaticBackup,
	type AutomaticBackup
} from '$lib/core/backup/automatic';

export {
	isBackupName,
	listAutomaticBackups,
	makeAutomaticBackup,
	readAutomaticBackup,
	type AutomaticBackup
};

const CHECK_EVERY_MS = 60 * 60 * 1000;

// process.env wins so a test (or container) can override the value loaded from .env.
const setting = (name: string) => process.env[name] ?? env[name];

/** BACKUP_DIR, or a backups folder next to the database (inside the Docker volume). */
export function backupDirectory() {
	return resolve(setting('BACKUP_DIR') || join(dirname(databasePath), 'backups'));
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Checks hourly and backs up once the last backup is a day old. BACKUP_AUTOMATIC=off stops it. */
export function startAutomaticBackups() {
	if (timer || setting('BACKUP_AUTOMATIC') === 'off' || process.env.VITEST) return;
	void backUpIfDue();
	timer = setInterval(() => void backUpIfDue(), CHECK_EVERY_MS);
	timer.unref?.();
}
