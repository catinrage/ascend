import { z } from 'zod';

export const backupEnvelopeSchema = z.object({
	format: z.literal('ascend'),
	version: z.number().int(),
	exportedAt: z.string(),
	data: z.record(z.string(), z.array(z.record(z.string(), z.unknown())))
});

export type BackupEnvelope = z.infer<typeof backupEnvelopeSchema>;
export const BACKUP_VERSION = 5;
/** Backups older than this predate duration-tracked exercises. */
export const BACKUP_MEASURE_VERSION = 5;
