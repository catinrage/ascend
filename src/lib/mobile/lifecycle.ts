import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';
import { goto } from '$app/navigation';
import { backUpIfDue } from '$lib/core/backup/automatic';
import { ensureMobileReady, flushMobileDatabase } from './sqlite';
import { mcpServer, mountMcpServer } from './mcp.svelte';
import { appUpdater, mountAppUpdater } from './updater.svelte';

export function mountMobileLifecycle(): () => void {
	const cleanups: (() => void)[] = [];

	cleanups.push(mountAppUpdater());
	cleanups.push(mountMcpServer());

	void ensureMobileReady()
		.then(() => backUpIfDue())
		.catch((error) => console.error('[mobile] startup failed', error));

	const handleVisibility = () => {
		if (document.visibilityState !== 'visible') {
			void flushMobileDatabase();
		}
	};
	document.addEventListener('visibilitychange', handleVisibility);
	cleanups.push(() => document.removeEventListener('visibilitychange', handleVisibility));

	if (Capacitor.isNativePlatform()) {
		void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
		void StatusBar.setBackgroundColor({ color: '#09090b' }).catch(() => undefined);

		const handles: Promise<{ remove: () => Promise<void> }>[] = [];
		handles.push(
			App.addListener('backButton', ({ canGoBack }) => {
				if (canGoBack) history.back();
				else void App.minimizeApp();
			})
		);
		handles.push(
			App.addListener('appStateChange', ({ isActive }) => {
				if (!isActive) void flushMobileDatabase();
				else {
					void appUpdater.handleAppResume();
					void mcpServer.refreshStatus();
				}
			})
		);
		handles.push(
			LocalNotifications.addListener('localNotificationActionPerformed', () => {
				void goto('/train/active');
			})
		);
		cleanups.push(() => {
			for (const promise of handles) {
				void promise.then((handle) => handle.remove()).catch(() => undefined);
			}
		});
	}

	return () => {
		for (const cleanup of cleanups) cleanup();
	};
}
