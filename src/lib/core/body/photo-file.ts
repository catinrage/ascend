import { UserError } from '$lib/core/errors';

const PHOTO_MAX_BYTES = 8 * 1024 * 1024;
const PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function base64ToBytes(base64: string): Uint8Array {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
	const chunkSize = 0x8000;
	let binary = '';
	for (let i = 0; i < bytes.length; i += chunkSize) {
		const chunk = bytes.subarray(i, i + chunkSize);
		binary += String.fromCharCode(...chunk);
	}
	return btoa(binary);
}

function matchesAscii(bytes: Uint8Array, offset: number, text: string): boolean {
	if (bytes.length < offset + text.length) return false;
	for (let i = 0; i < text.length; i++) {
		if (bytes[offset + i] !== text.charCodeAt(i)) return false;
	}
	return true;
}

function matchesBytes(bytes: Uint8Array, expected: Uint8Array): boolean {
	if (bytes.length < expected.length) return false;
	for (let i = 0; i < expected.length; i++) {
		if (bytes[i] !== expected[i]) return false;
	}
	return true;
}

export function decodeProgressPhoto(dataUrl: string): { buffer: Uint8Array; extension: string } {
	const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
	if (!match) throw new UserError('Choose a JPEG, PNG, or WebP photo.');
	let buffer: Uint8Array;
	try {
		buffer = base64ToBytes(match[2]);
	} catch {
		throw new UserError('The selected file is not a valid image.');
	}
	if (buffer.length === 0 || buffer.length > PHOTO_MAX_BYTES) {
		throw new UserError('Progress photos must be smaller than 8 MB.');
	}

	const mime = match[1];
	const valid =
		(mime === 'image/jpeg' &&
			buffer.length >= 3 &&
			buffer[0] === 0xff &&
			buffer[1] === 0xd8 &&
			buffer[2] === 0xff) ||
		(mime === 'image/png' && matchesBytes(buffer, PNG_MAGIC)) ||
		(mime === 'image/webp' && matchesAscii(buffer, 0, 'RIFF') && matchesAscii(buffer, 8, 'WEBP'));
	if (!valid) throw new UserError('The selected file is not a valid image.');

	return {
		buffer,
		extension: mime === 'image/jpeg' ? 'jpg' : mime.slice('image/'.length)
	};
}
