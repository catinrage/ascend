import { svelteTesting } from '@testing-library/svelte/vite';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { tmpdir } from 'node:os';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const isMobile = process.env.CAPACITOR === '1';
const pkgVersion =
	(JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { version?: string }).version ??
	'0.0.1';

const ascendMobileRemotes: Plugin = {
	name: 'ascend-mobile-remotes',
	enforce: 'pre',
	resolveId(id, importer) {
		if (!isMobile) return null;
		const cleanId = id.split('?')[0];
		const directMatch = cleanId.match(/(?:^|\/)features\/([^/]+)\/\1\.remote(?:\.ts)?$/);
		if (directMatch) {
			return resolve(`src/lib/mobile/remotes/${directMatch[1]}.remote.ts`);
		}
		if (importer && /\.remote(?:\.ts)?$/.test(cleanId)) {
			const full = resolve(dirname(importer.split('?')[0]), cleanId);
			const relMatch = full.match(/\/src\/lib\/features\/([^/]+)\/\1\.remote(?:\.ts)?$/);
			if (relMatch) {
				return resolve(`src/lib/mobile/remotes/${relMatch[1]}.remote.ts`);
			}
		}
		return null;
	}
};

export default defineConfig({
	define: {
		__ASCEND_LOCAL_DB__: JSON.stringify(isMobile),
		__ASCEND_APP_VERSION__: JSON.stringify(pkgVersion)
	},
	plugins: [ascendMobileRemotes, tailwindcss(), sveltekit()],
	// A second dev server (e.g. against a sandbox database) must use its own dependency cache;
	// sharing node_modules/.vite lets it re-optimize deps under a running server, which then
	// serves mixed chunks with two Svelte runtimes.
	cacheDir: process.env.VITE_CACHE_DIR || undefined,
	server: {
		// SQLite writes (including -wal/-shm) and stored photos must not trigger a full page reload.
		watch: {
			ignored: ['**/*.db', '**/*.db-wal', '**/*.db-shm', '**/.sandbox*/**', '**/progress-photos/**']
		}
	},
	test: {
		workspace: [
			{
				extends: './vite.config.ts',
				plugins: [svelteTesting()],
				test: {
					name: 'client',
					environment: 'jsdom',
					clearMocks: true,
					include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					exclude: ['src/lib/server/**'],
					setupFiles: ['./vitest-setup-client.ts']
				}
			},
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					// A throwaway default so no test can fall back to the developer's local.db;
					// suites that need data point DATABASE_URL at their own temp file.
					env: { DATABASE_URL: join(tmpdir(), `ascend-vitest-${process.pid}.db`) },
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
