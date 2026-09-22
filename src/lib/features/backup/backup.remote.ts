import { command, query } from '$app/server';
import { getRequestEvent } from '$app/server';
import { z } from 'zod';
import { requireUnlocked } from '$lib/server/auth/guard';
import { exportBackup, getDatabaseInfo, importBackup } from '$lib/server/backup/service';
import { backupEnvelopeSchema } from '$lib/schemas/backup';

export const getBackup = query(async () => {
	const { cookies } = getRequestEvent();
	await requireUnlocked(cookies);
	return exportBackup();
});

export const getDbInfo = query(async () => {
	const { cookies } = getRequestEvent();
	await requireUnlocked(cookies);
	return getDatabaseInfo();
});

export const restoreBackup = command(backupEnvelopeSchema, async (input) => {
	const { cookies } = getRequestEvent();
	await requireUnlocked(cookies);
	return importBackup(input);
});
