import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface McpServerStatus {
	running: boolean;
	port: number;
	ips: string[];
	urls: string[];
	requestCount: number;
}

export interface McpRequestEvent {
	requestId: string;
	method: string;
	path: string;
	body: string;
}

export interface AscendMcpPlugin {
	start(options: { port: number; token: string }): Promise<McpServerStatus>;
	stop(): Promise<McpServerStatus>;
	getStatus(): Promise<McpServerStatus>;
	respond(options: {
		requestId: string;
		status: number;
		body: string;
		contentType?: string;
	}): Promise<{ ok: boolean }>;
	addListener(
		eventName: 'mcpRequest',
		listenerFunc: (event: McpRequestEvent) => void
	): Promise<PluginListenerHandle>;
}

export const AscendMcp = registerPlugin<AscendMcpPlugin>('AscendMcp');
