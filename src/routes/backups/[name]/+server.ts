import { error } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RequestHandler } from './$types';
import { backupDirectory, isBackupName } from '$lib/server/backup/automatic';

/** Downloads one of the automatic daily backups. */
export const GET: RequestHandler = async ({ params }) => {
	// Only the server's own file names, so the path can never leave the backup folder.
	if (!isBackupName(params.name)) error(404, 'Backup not found');
	const file = await readFile(join(backupDirectory(), params.name)).catch(() => null);
	if (!file) error(404, 'Backup not found');

	return new Response(file, {
		headers: {
			'Content-Type': 'application/json',
			'Content-Disposition': `attachment; filename="${params.name}"`,
			'Cache-Control': 'no-store',
			'X-Content-Type-Options': 'nosniff'
		}
	});
};
