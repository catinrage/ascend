import { desc, eq, isNull } from 'drizzle-orm';
import { db, getCoreRuntime } from '$lib/core/runtime';
import {
	bodyMeasurements,
	bodyPhases,
	bodyWeightEntries,
	progressPhotos
} from '$lib/core/db/schema';
import type {
	LogBodyMeasurementInput,
	SaveProgressPhotoInput,
	StartBodyPhaseInput
} from '$lib/schemas/body';
import { bytesToBase64, decodeProgressPhoto } from './photo-file';
import { UserError } from '$lib/core/errors';

export async function logBodyWeight(input: {
	weightG: number;
	measuredAt?: number;
	condition?: string;
	notes?: string;
}) {
	const now = Date.now();
	const row = {
		id: crypto.randomUUID(),
		measuredAt: input.measuredAt ?? now,
		weightG: input.weightG,
		condition: input.condition ?? null,
		notes: input.notes ?? null
	};
	await db.insert(bodyWeightEntries).values(row);
	return row;
}

// Enough for a month of daily averages plus the week before, even with several weigh-ins a day.
export async function getWeightHistory(limit = 500) {
	return db
		.select()
		.from(bodyWeightEntries)
		.orderBy(desc(bodyWeightEntries.measuredAt))
		.limit(limit);
}

export async function logBodyMeasurement(input: LogBodyMeasurementInput) {
	const row = {
		id: crypto.randomUUID(),
		measuredAt: input.measuredAt ?? Date.now(),
		type: input.type,
		customName: input.type === 'custom' ? input.customName : null,
		valueMm: input.valueMm,
		notes: input.notes
	};
	await db.insert(bodyMeasurements).values(row);
	return row;
}

export async function getMeasurementHistory(limit = 100) {
	return db.select().from(bodyMeasurements).orderBy(desc(bodyMeasurements.measuredAt)).limit(limit);
}

export async function getBodyPhases() {
	return db.select().from(bodyPhases).orderBy(desc(bodyPhases.startsAt));
}

export async function startBodyPhase(input: StartBodyPhaseInput) {
	const timestamp = Date.now();
	const latestWeight = (
		await db.select().from(bodyWeightEntries).orderBy(desc(bodyWeightEntries.measuredAt)).limit(1)
	)[0];
	const phase = {
		id: crypto.randomUUID(),
		phase: input.phase,
		startsAt: timestamp,
		endsAt: null,
		startWeightG: latestWeight?.weightG ?? null,
		targetWeightG: input.targetWeightG,
		notes: input.notes
	};
	db.transaction((tx) => {
		tx.update(bodyPhases).set({ endsAt: timestamp }).where(isNull(bodyPhases.endsAt)).run();
		tx.insert(bodyPhases).values(phase).run();
	});
	return phase;
}

export async function endBodyPhase(id: string) {
	const phase = (
		await db.select({ id: bodyPhases.id }).from(bodyPhases).where(eq(bodyPhases.id, id)).limit(1)
	)[0];
	if (!phase) throw new UserError('Body phase not found.');
	await db.update(bodyPhases).set({ endsAt: Date.now() }).where(eq(bodyPhases.id, id));
	return { id };
}

export async function listProgressPhotos(limit = 60) {
	const rows = await db
		.select()
		.from(progressPhotos)
		.orderBy(desc(progressPhotos.capturedAt))
		.limit(limit);
	const photos = getCoreRuntime().photos;
	if (!photos.resolvePhotoSrc) {
		return rows.map((row) => ({ ...row, src: undefined as string | undefined }));
	}
	return Promise.all(
		rows.map(async (row) => ({
			...row,
			src: await photos.resolvePhotoSrc!(row.id, validateFilename(row.filePath)).catch(
				() => undefined
			)
		}))
	);
}

export async function saveProgressPhoto(input: SaveProgressPhotoInput) {
	const decoded = decodeProgressPhoto(input.dataUrl);
	const id = crypto.randomUUID();
	const filename = `${id}.${decoded.extension}`;
	const row = {
		id,
		capturedAt: input.capturedAt ?? Date.now(),
		type: input.type,
		filePath: filename,
		bodyWeightG: input.bodyWeightG,
		notes: input.notes
	};

	const store = getCoreRuntime().photos;
	await store.writePhoto(filename, decoded.buffer);
	try {
		await db.insert(progressPhotos).values(row);
	} catch (error) {
		await store.deletePhoto(filename).catch(() => undefined);
		throw error;
	}
	return row;
}

export async function deleteProgressPhoto(id: string) {
	const row = (await db.select().from(progressPhotos).where(eq(progressPhotos.id, id)).limit(1))[0];
	if (!row) throw new UserError('Progress photo not found.');

	await db.delete(progressPhotos).where(eq(progressPhotos.id, id));
	await getCoreRuntime().photos.deletePhoto(validateFilename(row.filePath));
	return { id };
}

export async function getProgressPhotoFile(id: string) {
	const row = (await db.select().from(progressPhotos).where(eq(progressPhotos.id, id)).limit(1))[0];
	if (!row) return null;

	return {
		buffer: await getCoreRuntime().photos.readPhoto(validateFilename(row.filePath)),
		contentType: contentTypeForFilename(row.filePath)
	};
}

/** Removes every stored progress photo file. Used when erasing all data. */
export async function clearProgressPhotoFiles() {
	await getCoreRuntime().photos.clearPhotos();
}

export async function exportProgressPhotoAttachment(filePath: string) {
	const bytes = await getCoreRuntime().photos.readPhoto(validateFilename(filePath));
	return bytesToBase64(bytes);
}

export async function restoreProgressPhotoAttachment(filePath: string, dataBase64: string) {
	const safeName = validateFilename(filePath);
	const extension = safeName.split('.').at(-1)?.toLowerCase();
	const mime = extension === 'jpg' ? 'image/jpeg' : `image/${extension}`;
	const decoded = decodeProgressPhoto(`data:${mime};base64,${dataBase64}`);
	if (decoded.extension !== extension) {
		throw new UserError('Progress photo extension does not match its data.');
	}
	await getCoreRuntime().photos.writePhoto(safeName, decoded.buffer);
}

function validateFilename(filePath: string) {
	if (
		!filePath ||
		filePath.includes('/') ||
		filePath.includes('\\') ||
		filePath === '.' ||
		filePath === '..'
	) {
		throw new UserError('Invalid progress photo path.');
	}
	return filePath;
}

function contentTypeForFilename(filename: string) {
	if (filename.endsWith('.png')) return 'image/png';
	if (filename.endsWith('.webp')) return 'image/webp';
	return 'image/jpeg';
}
