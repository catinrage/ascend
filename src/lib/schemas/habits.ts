import { z } from 'zod';
export const habitZone = z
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
export const kinds = [
	'check',
	'quantity',
	'duration',
	'counter',
	'avoid',
	'frequency',
	'range',
	'checklist',
	'auto'
] as const;
export const sources = ['workout', 'warmup', 'protein', 'calories', 'weight', 'photo'] as const;
export const routines = ['Morning', 'Afternoon', 'Evening', 'Anytime'] as const;
export const colors = ['Mint', 'Gold', 'Rose', 'Sky', 'Lilac'] as const;
export const icons = [
	'check',
	'heart',
	'water',
	'gym',
	'moon',
	'sun',
	'book',
	'steps',
	'apple',
	'timer'
] as const;
const time = z
	.string()
	.regex(/^([01]\d|2[0-3]):[0-5]\d$/)
	.or(z.literal(''));
export const habitConfig = z
	.object({
		kind: z.enum(kinds).default('check'),
		source: z.enum(sources).default('workout'),
		target: z.number().positive().max(1e8).default(1),
		max: z.number().positive().max(1e8).default(9),
		minimum: z.number().nonnegative().max(1e8).default(0),
		unit: z.string().trim().max(20).default(''),
		items: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
		icon: z.enum(icons).default('check'),
		color: z.enum(colors).default('Mint'),
		category: z.string().trim().max(32).default(''),
		routine: z.enum(routines).default('Anytime'),
		challenge: z.number().int().min(0).max(365).default(0),
		challengeStart: z.iso.date().optional(),
		vacationUntil: z.iso.date().or(z.literal('')).default(''),
		remindAt: time.default('')
	})
	.refine((c) => c.kind !== 'range' || c.max >= c.target)
	.refine((c) => c.kind !== 'counter' || Number.isInteger(c.target))
	.refine((c) => c.kind !== 'frequency' || (Number.isInteger(c.target) && c.target <= 7))
	.refine(
		(c) =>
			c.kind !== 'checklist' || (c.items.length > 0 && new Set(c.items).size === c.items.length)
	)
	.refine(
		(c) => !['quantity', 'duration', 'counter', 'range'].includes(c.kind) || c.minimum < c.target
	);
export type HabitConfig = z.output<typeof habitConfig>;
export function usesWeekdays(kind?: HabitConfig['kind']) {
	return kind !== 'avoid' && kind !== 'frequency';
}
export const defaults = habitConfig.parse({});
export const saveHabitSchema = z.object({
	id: z.uuid().optional(),
	name: z.string().trim().min(1).max(80),
	weekdays: z
		.string()
		.regex(/^[0-6]{1,7}$/)
		.refine((days) => new Set(days).size === days.length),
	archived: z.boolean(),
	timeZone: habitZone,
	config: habitConfig.optional()
});
export const reasons = [
	'Recovery',
	'Sick',
	'Travelling',
	'Busy',
	'Forgot',
	'Other',
	'Freeze'
] as const;
export const habitEntry = z.object({
	slips: z.number().int().min(1).max(9999).optional(),
	trigger: z.string().trim().max(160).optional(),
	value: z.number().min(0).max(1e9).optional(),
	items: z.array(z.number().int().min(0).max(14)).max(15).optional(),
	reason: z.enum(reasons).optional()
});
export type HabitEntry = z.infer<typeof habitEntry>;
export const checkHabitSchema = z.object({
	id: z.uuid(),
	day: z.iso.date(),
	done: z.boolean(),
	timeZone: habitZone,
	entry: habitEntry.optional()
});
export const habitOrder = z
	.array(z.uuid())
	.max(500)
	.refine((ids) => new Set(ids).size === ids.length);
export const habitAlerts = z.object({
	timeZone: habitZone,
	enabled: z.boolean(),
	morning: time,
	evening: time,
	risk: time
});
export type HabitAlerts = z.infer<typeof habitAlerts>;
export const batchHabits = z.array(saveHabitSchema).min(1).max(15);
export const pauseHabits = z.object({
	ids: habitOrder,
	until: z.iso.date().or(z.literal('')),
	timeZone: habitZone
});
