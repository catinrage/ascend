import { z } from 'zod';
import {
	listAutomaticBackups,
	makeAutomaticBackup,
	readAutomaticBackup
} from '$lib/core/backup/automatic';
import {
	exportBackup,
	exportCsvDataset,
	getDatabaseInfo,
	importBackup,
	resetAllData
} from '$lib/core/backup/service';
import { backupEnvelopeSchema } from '$lib/schemas/backup';
import { command, query } from '../rpc.svelte';

export const getBackup = query(async () => exportBackup());
export const getAutomaticBackups = query(async () => listAutomaticBackups());
export const getAutomaticBackupContent = query(z.string().min(1), async (name) =>
	readAutomaticBackup(name)
);
export const backUpNow = command(z.object({}), async () => makeAutomaticBackup());
export const getDbInfo = query(async () => getDatabaseInfo());
export const getCsvExport = query(
	z.enum(['workouts', 'sets', 'body-weight', 'measurements', 'nutrition', 'goals']),
	async (dataset) => exportCsvDataset(dataset)
);
export const restoreBackup = command(backupEnvelopeSchema, async (input) => importBackup(input));
export const eraseAllData = command(z.object({ confirmation: z.literal('DELETE') }), async () =>
	resetAllData()
);
