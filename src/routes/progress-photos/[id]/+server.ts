import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getProgressPhotoFile } from '$lib/server/body/service';

export const GET: RequestHandler = async ({ params }) => {
	const photo = await getProgressPhotoFile(params.id);
	if (!photo) error(404, 'Progress photo not found');

	return new Response(Buffer.from(photo.buffer), {
		headers: {
			'Content-Type': photo.contentType,
			'Cache-Control': 'private, max-age=31536000, immutable',
			'X-Content-Type-Options': 'nosniff'
		}
	});
};
