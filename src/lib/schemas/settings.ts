import { z } from 'zod';

export const updateWorkoutSettingsSchema = z.object({
	autoStartRestTimer: z.boolean(),
	timerSound: z.boolean(),
	timerVibration: z.boolean(),
	wakeLockDuringWorkout: z.boolean(),
	defaultRestSeconds: z.number().int().min(0).max(3600)
});
