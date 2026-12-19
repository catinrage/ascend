import { getAppSettings, updateWorkoutSettings } from '$lib/core/settings/service';
import { updateWorkoutSettingsSchema } from '$lib/schemas/settings';
import { command, query } from '../rpc.svelte';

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

export const saveWorkoutSettings = command(updateWorkoutSettingsSchema, async (input) =>
	updateWorkoutSettings(input)
);
