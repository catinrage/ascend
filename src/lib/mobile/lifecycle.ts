import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';
import { goto } from '$app/navigation';
import { syncReminders } from '$lib/client/habit-reminders';
import { HabitWidget, widgetAvailable, widgetTarget } from '$lib/client/habit-widget.svelte';
import { backUpIfDue } from '$lib/core/backup/automatic';
import { ensureMobileReady, flushMobileDatabase } from './sqlite';
import { mcpServer, mountMcpServer } from './mcp.svelte';
import { appUpdater, mountAppUpdater } from './updater.svelte';

export function mountMobileLifecycle(): () => void {
	const cleanups: (() => void)[] = [];

	cleanups.push(mountAppUpdater());
	cleanups.push(mountMcpServer());
	let timer: ReturnType<typeof setTimeout> | undefined;
	function sync() {
		clearTimeout(timer);
		timer = undefined;
		void syncReminders().catch((e) => console.warn('Reminder sync failed', e));
	}
	function schedule() {
		clearTimeout(timer);
		timer = setTimeout(sync, 500);
	}
	window.addEventListener('ascend-data-changed', schedule);
	cleanups.push(() => {
		clearTimeout(timer);
		window.removeEventListener('ascend-data-changed', schedule);
	});

	void ensureMobileReady()
		.then(() => Promise.all([backUpIfDue(), syncReminders()]))
		.catch((error) => console.error('[mobile] startup failed', error));

	const handleVisibility = () => {
		if (document.visibilityState !== 'visible') {
			if (timer !== undefined) sync();
			void flushMobileDatabase();
		}
	};
	document.addEventListener('visibilitychange', handleVisibility);
	cleanups.push(() => document.removeEventListener('visibilitychange', handleVisibility));

	if (Capacitor.isNativePlatform()) {
		void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
		void StatusBar.setBackgroundColor({ color: '#09090b' }).catch(() => undefined);

		const handles: Promise<{ remove: () => Promise<void> }>[] = [];
		if (widgetAvailable()) {
			handles.push(
				HabitWidget.addListener('openHabits', async (target) => {
					await goto('/habits');
					widgetTarget.pending = target;
				})
			);
		}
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
					schedule();
					void appUpdater.handleAppResume();
					void mcpServer.refreshStatus();
				}
			})
		);
		handles.push(
			LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
				if (event.notification.extra?.habit) return;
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
