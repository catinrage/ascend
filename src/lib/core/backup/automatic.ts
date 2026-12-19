// Daily backups saved automatically through the active runtime's backup store, so years of
// history survive a broken device or a bad restore even if nobody remembers to export.
// Each one is the same JSON as the manual export (photos included).

import { getCoreRuntime, type AutomaticBackup } from '$lib/core/runtime';
import { exportBackup } from './service';

export type { AutomaticBackup };

const DAY_MS = 86_400_000;
const NAME = /^ascend-backup-(\d{4}-\d{2}-\d{2})\.json$/;

export function isBackupName(name: string) {
	return NAME.test(name);
}

export async function listAutomaticBackups(): Promise<AutomaticBackup[]> {
	const backups = await getCoreRuntime().backups.listBackups();
	return backups
		.filter((backup) => isBackupName(backup.name))
		.sort((a, b) => b.name.localeCompare(a.name));
}

export async function readAutomaticBackup(name: string): Promise<string | null> {
	if (!isBackupName(name)) return null;
	return getCoreRuntime().backups.readBackup(name);
}

/** Writes today's backup (replacing one made earlier today) and drops the oldest. */
export async function makeAutomaticBackup(now = new Date()): Promise<AutomaticBackup | null> {
	const store = getCoreRuntime().backups;
	const name = `ascend-backup-${now.toISOString().slice(0, 10)}.json`;
	const payload = JSON.stringify(await exportBackup());
	await store.writeBackup(name, payload);
	const backups = await listAutomaticBackups();
	const keep = store.keepCount();
	await Promise.all(backups.slice(keep).map((backup) => store.deleteBackup(backup.name)));
	return backups.find((backup) => backup.name === name) ?? null;
}

export async function backUpIfDue(): Promise<void> {
	const [latest] = await listAutomaticBackups();
	if (latest && Date.now() - latest.createdAt < DAY_MS) return;
	try {
		const made = await makeAutomaticBackup();
		if (made) console.info(`[backup] saved ${made.name}`);
	} catch (error) {
		console.error('[backup] automatic backup failed', error);
	}
}
