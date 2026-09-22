import { command, query } from '$app/server';
import { exportBackup, getDatabaseInfo, importBackup } from '$lib/server/backup/service';
import { backupEnvelopeSchema } from '$lib/schemas/backup';

export const getBackup = query(async () => {
	return exportBackup();
});

export const getDbInfo = query(async () => {
	return getDatabaseInfo();
});

export const restoreBackup = command(backupEnvelopeSchema, async (input) => {
	return importBackup(input);
});
