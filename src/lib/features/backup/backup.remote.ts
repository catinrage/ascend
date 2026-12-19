import { command, query } from '$app/server';
import {
	exportBackup,
	exportCsvDataset,
	getDatabaseInfo,
	importBackup,
	resetAllData
} from '$lib/server/backup/service';
import { backupEnvelopeSchema } from '$lib/schemas/backup';
import {
	listAutomaticBackups,
	makeAutomaticBackup,
	readAutomaticBackup
} from '$lib/server/backup/automatic';
import { z } from 'zod';

export const getBackup = query(async () => {
	return exportBackup();
});

export const getAutomaticBackups = query(async () => listAutomaticBackups());
export const getAutomaticBackupContent = query(z.string().min(1), async (name) =>
	readAutomaticBackup(name)
);

export const backUpNow = command(z.object({}), async () => makeAutomaticBackup());

export const getDbInfo = query(async () => {
	return getDatabaseInfo();
});

export const getCsvExport = query(
	z.enum(['workouts', 'sets', 'body-weight', 'measurements', 'nutrition', 'goals']),
	async (dataset) => exportCsvDataset(dataset)
);

export const restoreBackup = command(backupEnvelopeSchema, async (input) => {
	return importBackup(input);
});

/** Erases everything. The literal confirmation guards against accidental or scripted calls. */
export const eraseAllData = command(z.object({ confirmation: z.literal('DELETE') }), async () =>
	resetAllData()
);
