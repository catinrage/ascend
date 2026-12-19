import adapterNode from '@sveltejs/adapter-node';
import adapterStatic from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const isMobile = process.env.CAPACITOR === '1';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://svelte.dev/docs/kit/integrations
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	compilerOptions: {
		experimental: {
			async: true
		}
	},

	kit: {
		adapter: isMobile
			? adapterStatic({
					pages: 'build-mobile',
					assets: 'build-mobile',
					fallback: 'index.html',
					precompress: false,
					strict: false
				})
			: adapterNode(),
		experimental: {
			remoteFunctions: !isMobile
		},
		...(isMobile ? { serviceWorker: { register: false } } : {})
	}
};

export default config;
