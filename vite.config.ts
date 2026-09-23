import { svelteTesting } from '@testing-library/svelte/vite';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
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
