import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { invalidateAll } from '$app/navigation';
import { errorMessage } from '$lib/errors';
import { handleMcpHttpPost } from './mcp-handler';
import { AscendMcp, type McpRequestEvent } from './mcp-plugin';
import { ensureMobileReady, flushMobileDatabase } from './sqlite';

const STORAGE_ENABLED = 'ascend.mcp.enabled';
const STORAGE_PORT = 'ascend.mcp.port';
const STORAGE_TOKEN = 'ascend.mcp.token';
const DEFAULT_PORT = 8765;

const appVersion = typeof __ASCEND_APP_VERSION__ !== 'undefined' ? __ASCEND_APP_VERSION__ : '0.4.0';

function readStorage(key: string): string | null {
	if (typeof localStorage === 'undefined') return null;
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function writeStorage(key: string, value: string): void {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(key, value);
	} catch {
		// Ignore quota / private mode storage errors.
	}
}

function generateToken(): string {
	const bytes = new Uint8Array(16);
	if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
		crypto.getRandomValues(bytes);
	} else {
		for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
	}
	return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function readInitialPort(): number {
	const raw = Number(readStorage(STORAGE_PORT));
	if (Number.isInteger(raw) && raw >= 1024 && raw <= 65535) return raw;
	return DEFAULT_PORT;
}

function readInitialToken(): string {
	const existing = readStorage(STORAGE_TOKEN)?.trim() ?? '';
	if (existing.length >= 16) return existing;
	const created = generateToken();
	writeStorage(STORAGE_TOKEN, created);
	return created;
}

let enabled = $state(readStorage(STORAGE_ENABLED) === '1');
let running = $state(false);
let busy = $state(false);
let port = $state(readInitialPort());
let token = $state(readInitialToken());
let ips = $state<string[]>([]);
let urls = $state<string[]>([]);
let requestCount = $state(0);
let lastError = $state('');

let mounted = false;
let listenerHandle: PluginListenerHandle | null = null;

function applyStatus(status: {
	running: boolean;
	port: number;
	ips: string[];
	urls: string[];
	requestCount: number;
}) {
	running = status.running;
	port = status.port;
	ips = status.ips ?? [];
	urls = status.urls ?? [];
	requestCount = status.requestCount ?? 0;
}

async function handleIncomingRequest(event: McpRequestEvent) {
	try {
		await ensureMobileReady();
		const response = await handleMcpHttpPost(event.body, {
			appVersion,
			flush: () => flushMobileDatabase(),
			onMutated: () => {
				void invalidateAll();
			}
		});
		await AscendMcp.respond({
			requestId: event.requestId,
			status: response.status,
			contentType: response.contentType,
			body: response.body
		});
		requestCount += 1;
	} catch (error) {
		await AscendMcp.respond({
			requestId: event.requestId,
			status: 500,
			contentType: 'application/json; charset=utf-8',
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: null,
				error: { code: -32603, message: errorMessage(error, 'MCP request failed.') }
			})
		}).catch(() => undefined);
	}
}

export const mcpServer = {
	get supported() {
		return Capacitor.isNativePlatform();
	},
	get enabled() {
		return enabled;
	},
	get running() {
		return running;
	},
	get busy() {
		return busy;
	},
	get port() {
		return port;
	},
	get token() {
		return token;
	},
	get ips() {
		return ips;
	},
	get urls() {
		return urls;
	},
	get requestCount() {
		return requestCount;
	},
	get lastError() {
		return lastError;
	},
	get primaryUrl() {
		return urls[0] ?? `http://<phone-ip>:${port}/mcp`;
	},
	async refreshStatus() {
		if (!Capacitor.isNativePlatform()) return;
		try {
			applyStatus(await AscendMcp.getStatus());
		} catch (error) {
			lastError = errorMessage(error, 'Could not read MCP server status.');
		}
	},
	async setPort(nextPort: number) {
		if (!Number.isInteger(nextPort) || nextPort < 1024 || nextPort > 65535) {
			lastError = 'Port must be between 1024 and 65535.';
			return;
		}
		port = nextPort;
		writeStorage(STORAGE_PORT, String(nextPort));
		lastError = '';
		if (running && Capacitor.isNativePlatform()) {
			await mcpServer.start();
		}
	},
	async start() {
		if (!Capacitor.isNativePlatform()) {
			lastError = 'The LAN MCP server runs inside the Android app.';
			return false;
		}
		busy = true;
		lastError = '';
		try {
			await ensureMobileReady();
			const status = await AscendMcp.start({ port, token });
			applyStatus(status);
			enabled = true;
			writeStorage(STORAGE_ENABLED, '1');
			writeStorage(STORAGE_PORT, String(port));
			writeStorage(STORAGE_TOKEN, token);
			return true;
		} catch (error) {
			running = false;
			lastError = errorMessage(error, 'Could not start the MCP server.');
			return false;
		} finally {
			busy = false;
		}
	},
	async stop() {
		enabled = false;
		writeStorage(STORAGE_ENABLED, '0');
		if (!Capacitor.isNativePlatform()) {
			running = false;
			return;
		}
		busy = true;
		lastError = '';
		try {
			applyStatus(await AscendMcp.stop());
		} catch (error) {
			lastError = errorMessage(error, 'Could not stop the MCP server.');
		} finally {
			busy = false;
		}
	},
	async setEnabled(next: boolean) {
		if (next) return mcpServer.start();
		await mcpServer.stop();
		return true;
	},
	async rotateToken() {
		token = generateToken();
		writeStorage(STORAGE_TOKEN, token);
		lastError = '';
		if (running && Capacitor.isNativePlatform()) {
			await mcpServer.start();
		}
	}
};

export function mountMcpServer(): () => void {
	if (!Capacitor.isNativePlatform() || mounted) {
		return () => {};
	}
	mounted = true;

	let disposed = false;
	void AscendMcp.addListener('mcpRequest', (event) => {
		void handleIncomingRequest(event);
	})
		.then((handle) => {
			if (disposed) {
				void handle.remove().catch(() => undefined);
			} else {
				listenerHandle = handle;
			}
		})
		.catch((error) => {
			lastError = errorMessage(error, 'Could not register MCP listener.');
		});

	if (enabled) {
		void mcpServer.start();
	} else {
		void mcpServer.refreshStatus();
	}

	return () => {
		disposed = true;
		mounted = false;
		const handle = listenerHandle;
		listenerHandle = null;
		if (handle) {
			void handle.remove().catch(() => undefined);
		}
	};
}
