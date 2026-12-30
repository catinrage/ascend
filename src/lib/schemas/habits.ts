import { z } from 'zod';

const timeZone = z
	.string()
	.min(1)
	.max(64)
	.refine((value) => {
		try {
			new Intl.DateTimeFormat('en', { timeZone: value });
			return true;
		} catch {
			return false;
		}
	});

export const saveHabitSchema = z.object({
	id: z.uuid().optional(),
	name: z.string().trim().min(1).max(80),
	// Ascend uses Sunday = 0. Store the selected weekday digits together, e.g. 135.
	weekdays: z
		.string()
		.regex(/^[0-6]{1,7}$/)
		.refine((days) => new Set(days).size === days.length),
	archived: z.boolean(),
	timeZone
});

export const checkHabitSchema = z.object({
	id: z.uuid(),
	day: z.iso.date(),
	done: z.boolean(),
	timeZone
});
