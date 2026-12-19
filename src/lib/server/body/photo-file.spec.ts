import { describe, expect, it } from 'vitest';
import { decodeProgressPhoto } from './photo-file';

describe('decodeProgressPhoto', () => {
	it('accepts a matching PNG payload', () => {
		const bytes = Buffer.from('89504e470d0a1a0a', 'hex');
		const photo = decodeProgressPhoto(`data:image/png;base64,${bytes.toString('base64')}`);
		expect(photo.extension).toBe('png');
		expect(Array.from(photo.buffer)).toEqual(Array.from(bytes));
	});

	it('rejects bytes that do not match the declared image type', () => {
		const fake = Buffer.from('not a jpeg');
		expect(() => decodeProgressPhoto(`data:image/jpeg;base64,${fake.toString('base64')}`)).toThrow(
			'not a valid image'
		);
	});
});
