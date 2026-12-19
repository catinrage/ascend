import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface AscendVersionInfo {
	versionName: string;
	versionCode: number;
	canInstallPackages: boolean;
	hasPendingApk: boolean;
	pendingVersion: string | null;
}

export interface DownloadProgressEvent {
	downloadedBytes: number;
	totalBytes: number;
	percent: number;
}

export interface AscendUpdaterPlugin {
	getVersionInfo(): Promise<AscendVersionInfo>;
	canInstallPackages(): Promise<{ allowed: boolean }>;
	openInstallPermissionSettings(): Promise<{ opened: boolean }>;
	downloadApk(options: {
		url: string;
		sha256?: string;
		version?: string;
	}): Promise<{ downloadedBytes: number; sha256: string; canInstallPackages: boolean }>;
	installDownloadedApk(): Promise<{ status: 'permission_required' | 'installer_launched' }>;
	addListener(
		eventName: 'downloadProgress',
		listenerFunc: (event: DownloadProgressEvent) => void
	): Promise<PluginListenerHandle>;
}

export const AscendUpdater = registerPlugin<AscendUpdaterPlugin>('AscendUpdater');
