import { z } from 'zod';
import {
	durationSecondsSchema,
	loadTypeSchema,
	scheduleModeSchema,
	setTypeSchema,
	uuidSchema
} from '$lib/schemas/common';

const planNameSchema = z.string().trim().min(1).max(120);
const coachNotesSchema = z.string().trim().max(3000).nullable();

export const createPlanSchema = z.object({
	name: planNameSchema,
	dayCount: z.number().int().min(1).max(7),
	activate: z.boolean(),
	coachNotes: coachNotesSchema.default(null)
});

export const duplicatePlanSchema = z.object({
	id: z.uuid(),
	name: planNameSchema.optional()
});

export const updatePlanSchema = z.object({
	id: z.uuid(),
	name: planNameSchema,
	description: z.string().trim().max(1000).nullable(),
	coachNotes: coachNotesSchema
});

// A target is either a rep range (minReps–maxReps) or a time per set (durationSeconds),
// matching whether the exercise is counted in reps or timed.
const plannedTargetShape = {
	setCount: z.number().int().min(1).max(12),
	restSeconds: z.number().int().min(0).max(3600),
	minReps: z.number().int().min(1).max(1000).nullable().default(null),
	maxReps: z.number().int().min(1).max(1000).nullable().default(null),
	durationSeconds: durationSecondsSchema.nullable().default(null),
	targetRir: z.number().int().min(0).max(10).nullable(),
	notes: z.string().trim().max(1000).nullable()
};

type TargetAmount = {
	minReps: number | null;
	maxReps: number | null;
	durationSeconds: number | null;
};

function checkTargetAmount(input: TargetAmount, context: z.RefinementCtx) {
	if (input.durationSeconds !== null) {
		if (input.minReps !== null || input.maxReps !== null) {
			context.addIssue({
				code: 'custom',
				path: ['durationSeconds'],
				message: 'Set either reps or a duration, not both.'
			});
		}
		return;
	}
	if (input.minReps === null || input.maxReps === null) {
		context.addIssue({ code: 'custom', path: ['minReps'], message: 'Set the reps or a duration.' });
	} else if (input.maxReps < input.minReps) {
		context.addIssue({
			code: 'custom',
			path: ['maxReps'],
			message: 'Maximum reps must be at least the minimum reps.'
		});
	}
}

export const updatePlannedExerciseSchema = z
	.object({ id: z.uuid(), ...plannedTargetShape })
	.superRefine(checkTargetAmount);

export const addPlanExerciseSchema = z
	.object({ planDayId: z.uuid(), exerciseId: z.uuid(), ...plannedTargetShape })
	.superRefine(checkTargetAmount);

export const addPlanDaySchema = z.object({
	planId: z.uuid(),
	name: z.string().trim().min(1).max(120).optional()
});

export const planIdSchema = z.object({ id: z.uuid() });

/** Pairs a planned exercise with the one after it (a superset), or takes it out of one. */
export const linkSupersetSchema = z.object({ id: z.uuid(), linked: z.boolean() });

export const movePlannedExerciseSchema = z.object({
	id: z.uuid(),
	direction: z.enum(['up', 'down'])
});

export const updatePlanDaySchema = z.object({
	id: z.uuid(),
	name: z.string().trim().min(1).max(120),
	title: z.string().trim().max(160).nullable(),
	notes: z.string().trim().max(2000).nullable()
});

export const movePlanDaySchema = z.object({
	id: z.uuid(),
	direction: z.enum(['up', 'down'])
});

const sideAmountSchema = z.object({
	weightG: z.number().int().min(0).max(1_000_000),
	reps: z.number().int().min(0).max(1000).nullable(),
	durationSeconds: z.number().int().min(0).max(86_400).nullable()
});

// A set records reps for rep-counted exercises and durationSeconds for timed ones.
// A set broken into bouts ("10+10+10" seconds) also lists them; the total is in
// reps or durationSeconds. A set done one side at a time (a concentration curl) lists
// each side; the totals then hold the stronger side.
const setAmountShape = {
	reps: z.number().int().min(1).max(1000).nullable().default(null),
	durationSeconds: durationSecondsSchema.nullable().default(null),
	bouts: z.array(z.number().int().min(1).max(86_400)).min(2).max(20).nullable().default(null),
	sides: z.object({ left: sideAmountSchema, right: sideAmountSchema }).nullable().default(null)
};

type SideAmountInput = z.infer<typeof sideAmountSchema>;

function checkSetAmount(
	input: {
		reps: number | null;
		durationSeconds: number | null;
		bouts: number[] | null;
		sides: { left: SideAmountInput; right: SideAmountInput } | null;
	},
	context: z.RefinementCtx
) {
	if (input.sides) {
		const timed = input.durationSeconds !== null;
		for (const side of ['left', 'right'] as const) {
			const amount = input.sides[side];
			if ((timed ? amount.durationSeconds : amount.reps) === null) {
				context.addIssue({
					code: 'custom',
					path: ['sides', side],
					message: timed ? 'Log the time for each side.' : 'Log the reps for each side.'
				});
			}
		}
		if (input.bouts) {
			context.addIssue({
				code: 'custom',
				path: ['bouts'],
				message: 'A set done one side at a time cannot also be split into bouts.'
			});
		}
	}
	if ((input.reps === null) === (input.durationSeconds === null)) {
		context.addIssue({
			code: 'custom',
			path: ['reps'],
			message: 'Log either reps or a duration for the set.'
		});
		return;
	}
	const total = input.reps ?? input.durationSeconds;
	if (input.bouts && input.bouts.reduce((sum, bout) => sum + bout, 0) !== total) {
		context.addIssue({
			code: 'custom',
			path: ['bouts'],
			message: 'The bouts must add up to the set total.'
		});
	}
}

export const startWorkoutSchema = z.object({
	id: z.uuid().optional(),
	planDayId: z.uuid().optional(),
	startedAt: z.number().int().positive().optional(),
	exerciseIds: z.record(z.string(), z.uuid()).optional()
});

export const startHomeWorkoutSchema = z.object({
	id: z.uuid().optional(),
	startedAt: z.number().int().positive().optional()
});

export const logWorkoutSetSchema = z
	.object({
		id: z.uuid(),
		sessionId: z.uuid().optional(),
		sessionExerciseId: z.uuid(),
		completedAt: z.number().int().positive().optional(),
		loadType: loadTypeSchema.optional(),
		...setAmountShape,
		displayWeightG: z.number().int().min(0).max(1_000_000),
		type: setTypeSchema.default('working'),
		rir: z.number().int().min(0).max(10).nullable().default(null),
		rpeX10: z.number().int().min(10).max(100).nullable().default(null),
		notes: z.string().trim().max(500).nullable().default(null),
		barId: z.uuid().nullable().default(null),
		platesPerSideG: z
			.array(z.number().int().positive().max(100_000))
			.max(20)
			.nullable()
			.default(null)
	})
	.superRefine(checkSetAmount);

export const updateWorkoutSetSchema = z
	.object({
		id: z.uuid(),
		sessionId: z.uuid().optional(),
		loadType: loadTypeSchema.optional(),
		...setAmountShape,
		displayWeightG: z.number().int().min(0).max(1_000_000),
		type: setTypeSchema,
		rir: z.number().int().min(0).max(10).nullable(),
		rpeX10: z.number().int().min(10).max(100).nullable(),
		notes: z.string().trim().max(500).nullable(),
		barId: z.uuid().nullable(),
		platesPerSideG: z.array(z.number().int().positive().max(100_000)).max(20).nullable()
	})
	.superRefine(checkSetAmount);

export const deleteWorkoutSetSchema = z.object({
	id: z.uuid(),
	sessionId: z.uuid().optional(),
	allowMissing: z.boolean().optional()
});

export const setWorkoutExerciseSkippedSchema = z.object({
	sessionId: z.uuid().optional(),
	sessionExerciseId: z.uuid(),
	skipped: z.boolean(),
	reason: z
		.enum(['pain', 'equipment_unavailable', 'time', 'coach_instruction', 'fatigue', 'other'])
		.nullable(),
	at: z.number().int().positive().optional()
});

export const substituteWorkoutExerciseSchema = z.object({
	sessionId: z.uuid().optional(),
	sessionExerciseId: z.uuid(),
	exerciseId: z.uuid(),
	reason: z.string().trim().max(300).nullable(),
	replacementId: z.uuid().optional(),
	at: z.number().int().positive().optional()
});

export const updateWorkoutSessionSchema = z.object({
	sessionId: z.uuid().optional(),
	energyBefore: z.number().int().min(1).max(5).nullable(),
	sleepHours: z.number().min(0).max(24).nullable(),
	soreness: z.number().int().min(1).max(5).nullable(),
	motivation: z.number().int().min(1).max(5).nullable(),
	notes: z.string().trim().max(2000).nullable()
});

export const finishWorkoutSchema = z.object({
	sessionId: z.uuid().optional(),
	endedAt: z.number().int().positive().optional(),
	energyAfter: z.number().int().min(1).max(5).nullable(),
	difficulty: z.number().int().min(1).max(5).nullable(),
	painLevel: z.enum(['none', 'mild', 'moderate', 'severe']).nullable(),
	bodyWeightG: z.number().int().positive().max(500_000).nullable(),
	satisfaction: z.number().int().min(1).max(5).nullable().default(null),
	reflection: z.string().trim().max(2000).nullable().default(null)
});

export const warmupActionSchema = z.object({
	sessionId: z.uuid().optional(),
	action: z.enum(['start', 'finish', 'skip']),
	at: z.number().int().positive().optional()
});

export const addWorkoutExerciseSchema = z.object({
	id: z.uuid().optional(),
	sessionId: z.uuid().optional(),
	exerciseId: z.uuid()
});

export const removeWorkoutExerciseSchema = z.object({
	sessionId: z.uuid().optional(),
	sessionExerciseId: z.uuid()
});

export const cancelWorkoutSchema = z.object({
	sessionId: z.uuid().optional()
});

export const savePlanScheduleSchema = z
	.object({
		scheduleMode: scheduleModeSchema,
		slots: z
			.array(
				z.object({
					planDayId: uuidSchema,
					weekday: z.number().int().min(0).max(6)
				})
			)
			.max(7)
	})
	.superRefine((input, context) => {
		const usedWeekdays = new Set<number>();
		for (const [index, slot] of input.slots.entries()) {
			if (usedWeekdays.has(slot.weekday)) {
				context.addIssue({
					code: 'custom',
					path: ['slots', index, 'weekday'],
					message: 'Each weekday can only have one training day.'
				});
			}
			usedWeekdays.add(slot.weekday);
		}
		if (input.scheduleMode === 'weekly' && input.slots.length === 0) {
			context.addIssue({
				code: 'custom',
				path: ['slots'],
				message: 'Choose at least one day for a weekly schedule.'
			});
		}
	});
