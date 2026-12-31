import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { widgetDays } from '$lib/domain/habit-widget';
import type { HabitStats } from '$lib/domain/habits';

type Target = { id?: string };
interface WidgetPlugin {
	update(options: { privateMode: boolean; days: ReturnType<typeof widgetDays> }): Promise<void>;
	pin(): Promise<{ requested: boolean }>;
	addListener(
		event: 'openHabits',
		listener: (target: Target) => void
	): Promise<PluginListenerHandle>;
}

export const HabitWidget = registerPlugin<WidgetPlugin>('AscendHabitWidget');
export const widgetTarget = $state<{ pending: Target | null }>({ pending: null });

export function widgetAvailable() {
	return (
		__ASCEND_LOCAL_DB__ &&
		Capacitor.getPlatform() === 'android' &&
		Capacitor.isPluginAvailable('AscendHabitWidget')
	);
}

export async function publishWidget(habits: HabitStats[], today: string, privateMode: boolean) {
	if (!widgetAvailable()) return;
	await HabitWidget.update({ privateMode, days: widgetDays(habits, today, privateMode) }).catch(
		(error) => console.warn('Widget update failed', error)
	);
}
