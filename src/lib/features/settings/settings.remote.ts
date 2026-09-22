import { query } from '$app/server';
import { getAppSettings } from '$lib/server/settings/service';

export const getSettings = query(async () => {
	const settings = await getAppSettings();
	return {
		id: settings.id,
		weightUnit: settings.weightUnit,
		measurementUnit: settings.measurementUnit,
		timezone: settings.timezone,
		theme: settings.theme,
		autoLockMinutes: settings.autoLockMinutes,
		autoStartRestTimer: settings.autoStartRestTimer,
		timerSound: settings.timerSound,
		timerVibration: settings.timerVibration,
		wakeLockDuringWorkout: settings.wakeLockDuringWorkout,
		defaultRestSeconds: settings.defaultRestSeconds,
		createdAt: settings.createdAt,
		updatedAt: settings.updatedAt
	};
});
