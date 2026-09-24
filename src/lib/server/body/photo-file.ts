import { UserError } from '$lib/server/errors';

const PHOTO_MAX_BYTES = 8 * 1024 * 1024;

export function decodeProgressPhoto(dataUrl: string) {
	const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
	if (!match) throw new UserError('Choose a JPEG, PNG, or WebP photo.');
	const buffer = Buffer.from(match[2], 'base64');
	if (buffer.length === 0 || buffer.length > PHOTO_MAX_BYTES) {
		throw new UserError('Progress photos must be smaller than 8 MB.');
	}

	const mime = match[1];
	const valid =
		(mime === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
		(mime === 'image/png' &&
			buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) ||
		(mime === 'image/webp' &&
			buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
			buffer.subarray(8, 12).toString('ascii') === 'WEBP');
	if (!valid) throw new UserError('The selected file is not a valid image.');

	return {
		buffer,
		extension: mime === 'image/jpeg' ? 'jpg' : mime.slice('image/'.length)
	};
}
