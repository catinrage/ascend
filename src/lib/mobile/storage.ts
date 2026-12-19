import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { base64ToBytes, bytesToBase64 } from '$lib/core/body/photo-file';
import type { AutomaticBackup, BackupFileStore, PhotoFileStore } from '$lib/core/runtime';

const DB_PATH = 'ascend.db';
const PHOTOS_DIR = 'progress-photos';
const BACKUPS_DIR = 'backups';
const DEFAULT_BACKUP_KEEP = 14;

const IDB_NAME = 'ascend-mobile-files';
const IDB_STORE = 'files';

type StoredEntry = { path: string; bytes: Uint8Array; updatedAt: number };

const memoryFiles = new Map<string, StoredEntry>();
const photoUrlCache = new Map<string, string>();
let idbPromise: Promise<IDBDatabase> | null = null;

function isNative(): boolean {
	return Capacitor.isNativePlatform();
}

function hasIndexedDb(): boolean {
	return typeof indexedDB !== 'undefined';
}

function openIdb(): Promise<IDBDatabase> {
	if (!idbPromise) {
		idbPromise = new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open(IDB_NAME, 1);
			request.onupgradeneeded = () => {
				if (!request.result.objectStoreNames.contains(IDB_STORE)) {
					request.result.createObjectStore(IDB_STORE, { keyPath: 'path' });
				}
			};
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => {
				idbPromise = null;
				reject(request.error ?? new Error('Could not open local file storage.'));
			};
		});
	}
	return idbPromise;
}

async function idbGet(path: string): Promise<StoredEntry | null> {
	if (!hasIndexedDb()) return memoryFiles.get(path) ?? null;
	const db = await openIdb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(IDB_STORE, 'readonly');
		const req = tx.objectStore(IDB_STORE).get(path);
		req.onsuccess = () => {
			const result = req.result as StoredEntry | undefined;
			if (!result) {
				resolve(null);
				return;
			}
			const bytes =
				result.bytes instanceof Uint8Array
					? result.bytes
					: new Uint8Array(result.bytes as unknown as ArrayBuffer);
			resolve({ path: result.path, bytes, updatedAt: result.updatedAt });
		};
		req.onerror = () => reject(req.error ?? new Error('Failed reading local file.'));
	});
}

async function idbPut(path: string, bytes: Uint8Array): Promise<void> {
	const entry: StoredEntry = { path, bytes: bytes.slice(), updatedAt: Date.now() };
	if (!hasIndexedDb()) {
		memoryFiles.set(path, entry);
		return;
	}
	const db = await openIdb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(IDB_STORE, 'readwrite');
		tx.objectStore(IDB_STORE).put(entry);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error ?? new Error('Failed writing local file.'));
	});
}

async function idbDelete(path: string): Promise<void> {
	if (!hasIndexedDb()) {
		memoryFiles.delete(path);
		return;
	}
	const db = await openIdb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(IDB_STORE, 'readwrite');
		tx.objectStore(IDB_STORE).delete(path);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error ?? new Error('Failed deleting local file.'));
	});
}

async function idbListPrefix(prefix: string): Promise<StoredEntry[]> {
	if (!hasIndexedDb()) {
		return [...memoryFiles.values()].filter((entry) => entry.path.startsWith(prefix));
	}
	const db = await openIdb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(IDB_STORE, 'readonly');
		const req = tx.objectStore(IDB_STORE).getAll();
		req.onsuccess = () => {
			const all = (req.result as StoredEntry[]) ?? [];
			resolve(
				all
					.filter((entry) => entry.path.startsWith(prefix))
					.map((entry) => ({
						path: entry.path,
						bytes:
							entry.bytes instanceof Uint8Array
								? entry.bytes
								: new Uint8Array(entry.bytes as unknown as ArrayBuffer),
						updatedAt: entry.updatedAt
					}))
			);
		};
		req.onerror = () => reject(req.error ?? new Error('Failed listing local files.'));
	});
}

async function ensureNativeDir(path: string): Promise<void> {
	try {
		await Filesystem.mkdir({ directory: Directory.Data, path, recursive: true });
	} catch {
		// Directory already exists.
	}
}

function contentTypeForPhoto(filename: string): string {
	if (filename.endsWith('.png')) return 'image/png';
	if (filename.endsWith('.webp')) return 'image/webp';
	return 'image/jpeg';
}

function revokeCachedPhotoUrl(filename: string): void {
	const existing = photoUrlCache.get(filename);
	if (existing && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
		URL.revokeObjectURL(existing);
	}
	photoUrlCache.delete(filename);
}

function clearAllCachedPhotoUrls(): void {
	for (const filename of [...photoUrlCache.keys()]) {
		revokeCachedPhotoUrl(filename);
	}
}

export async function readMobileDatabaseBytes(): Promise<Uint8Array | null> {
	if (isNative()) {
		for (const candidate of [DB_PATH, `${DB_PATH}.bak`]) {
			try {
				const result = await Filesystem.readFile({ directory: Directory.Data, path: candidate });
				if (typeof result.data === 'string') return base64ToBytes(result.data);
				return new Uint8Array(await result.data.arrayBuffer());
			} catch {
				// Try backup copy if primary file is missing or unreadable.
			}
		}
		return null;
	}
	const entry = await idbGet(DB_PATH);
	return entry ? entry.bytes : null;
}

export async function writeMobileDatabaseBytes(bytes: Uint8Array): Promise<void> {
	if (isNative()) {
		const tmpPath = `${DB_PATH}.tmp`;
		const bakPath = `${DB_PATH}.bak`;
		await Filesystem.writeFile({
			directory: Directory.Data,
			path: tmpPath,
			data: bytesToBase64(bytes)
		});
		await Filesystem.deleteFile({ directory: Directory.Data, path: bakPath }).catch(
			() => undefined
		);
		await Filesystem.rename({
			directory: Directory.Data,
			toDirectory: Directory.Data,
			from: DB_PATH,
			to: bakPath
		}).catch(() => undefined);
		await Filesystem.rename({
			directory: Directory.Data,
			toDirectory: Directory.Data,
			from: tmpPath,
			to: DB_PATH
		});
		return;
	}
	await idbPut(DB_PATH, bytes);
}

export async function clearMobileStorageForTests(): Promise<void> {
	clearAllCachedPhotoUrls();
	memoryFiles.clear();
}

export function createMobilePhotoStore(): PhotoFileStore {
	const store: PhotoFileStore = {
		async writePhoto(filename, bytes) {
			revokeCachedPhotoUrl(filename);
			if (isNative()) {
				await ensureNativeDir(PHOTOS_DIR);
				await Filesystem.writeFile({
					directory: Directory.Data,
					path: `${PHOTOS_DIR}/${filename}`,
					data: bytesToBase64(bytes)
				});
				return;
			}
			await idbPut(`${PHOTOS_DIR}/${filename}`, bytes);
		},
		async readPhoto(filename) {
			if (isNative()) {
				const result = await Filesystem.readFile({
					directory: Directory.Data,
					path: `${PHOTOS_DIR}/${filename}`
				});
				if (typeof result.data === 'string') return base64ToBytes(result.data);
				return new Uint8Array(await result.data.arrayBuffer());
			}
			const entry = await idbGet(`${PHOTOS_DIR}/${filename}`);
			if (!entry) throw new Error('Progress photo file not found.');
			return entry.bytes;
		},
		async deletePhoto(filename) {
			revokeCachedPhotoUrl(filename);
			if (isNative()) {
				await Filesystem.deleteFile({
					directory: Directory.Data,
					path: `${PHOTOS_DIR}/${filename}`
				}).catch(() => undefined);
				return;
			}
			await idbDelete(`${PHOTOS_DIR}/${filename}`);
		},
		async clearPhotos() {
			clearAllCachedPhotoUrls();
			if (isNative()) {
				await Filesystem.rmdir({
					directory: Directory.Data,
					path: PHOTOS_DIR,
					recursive: true
				}).catch(() => undefined);
				return;
			}
			const entries = await idbListPrefix(`${PHOTOS_DIR}/`);
			await Promise.all(entries.map((entry) => idbDelete(entry.path)));
		},
		async resolvePhotoSrc(_id, filename) {
			const cached = photoUrlCache.get(filename);
			if (cached) return cached;
			const bytes = await store.readPhoto(filename);
			const mime = contentTypeForPhoto(filename);
			const url =
				typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
					? URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }))
					: `data:${mime};base64,${bytesToBase64(bytes)}`;
			photoUrlCache.set(filename, url);
			return url;
		}
	};
	return store;
}

export function createMobileBackupStore(): BackupFileStore {
	const encoder = new TextEncoder();
	const decoder = new TextDecoder();
	return {
		async listBackups(): Promise<AutomaticBackup[]> {
			if (isNative()) {
				try {
					const listing = await Filesystem.readdir({
						directory: Directory.Data,
						path: BACKUPS_DIR
					});
					return listing.files
						.filter((file) => file.type === 'file')
						.map((file) => ({
							name: file.name,
							sizeBytes: file.size ?? 0,
							createdAt: Number(file.mtime ?? Date.now())
						}));
				} catch {
					return [];
				}
			}
			const entries = await idbListPrefix(`${BACKUPS_DIR}/`);
			return entries.map((entry) => ({
				name: entry.path.slice(`${BACKUPS_DIR}/`.length),
				sizeBytes: entry.bytes.byteLength,
				createdAt: entry.updatedAt
			}));
		},
		async writeBackup(name, jsonContent) {
			if (isNative()) {
				await ensureNativeDir(BACKUPS_DIR);
				const target = `${BACKUPS_DIR}/${name}`;
				const tmp = `${target}.tmp`;
				await Filesystem.writeFile({
					directory: Directory.Data,
					path: tmp,
					data: jsonContent,
					encoding: Encoding.UTF8
				});
				await Filesystem.deleteFile({ directory: Directory.Data, path: target }).catch(
					() => undefined
				);
				await Filesystem.rename({
					directory: Directory.Data,
					toDirectory: Directory.Data,
					from: tmp,
					to: target
				});
				return;
			}
			await idbPut(`${BACKUPS_DIR}/${name}`, encoder.encode(jsonContent));
		},
		async readBackup(name) {
			if (isNative()) {
				try {
					const result = await Filesystem.readFile({
						directory: Directory.Data,
						path: `${BACKUPS_DIR}/${name}`,
						encoding: Encoding.UTF8
					});
					return typeof result.data === 'string' ? result.data : await result.data.text();
				} catch {
					return null;
				}
			}
			const entry = await idbGet(`${BACKUPS_DIR}/${name}`);
			return entry ? decoder.decode(entry.bytes) : null;
		},
		async deleteBackup(name) {
			if (isNative()) {
				await Filesystem.deleteFile({
					directory: Directory.Data,
					path: `${BACKUPS_DIR}/${name}`
				}).catch(() => undefined);
				return;
			}
			await idbDelete(`${BACKUPS_DIR}/${name}`);
		},
		keepCount() {
			return DEFAULT_BACKUP_KEEP;
		}
	};
}

export async function exportOrShareFile(options: {
	filename: string;
	mimeType: string;
	content: string;
}): Promise<void> {
	if (isNative()) {
		await Filesystem.writeFile({
			directory: Directory.Cache,
			path: options.filename,
			data: options.content,
			encoding: Encoding.UTF8
		});
		const { uri } = await Filesystem.getUri({
			directory: Directory.Cache,
			path: options.filename
		});
		await Share.share({
			title: options.filename,
			url: uri,
			dialogTitle: `Save or share ${options.filename}`
		});
		return;
	}
	const url = URL.createObjectURL(new Blob([options.content], { type: options.mimeType }));
	const anchor = document.createElement('a');
	anchor.href = url;
	anchor.download = options.filename;
	anchor.click();
	URL.revokeObjectURL(url);
}
