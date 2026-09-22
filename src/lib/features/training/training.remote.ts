import { command, query } from '$app/server';
import {
	addPlanDaySchema,
	addPlanExerciseSchema,
	createPlanSchema,
	savePlanScheduleSchema
} from '$lib/schemas/training';
import {
	addPlanExercise,
	addActivePlanDay,
	createActivePlan,
	getActivePlanBuilder,
	getActivePlanSchedule,
	listPlans,
	saveActivePlanSchedule
} from '$lib/server/training/service';

export const getPlans = query(async () => listPlans());
export const createPlan = command(createPlanSchema, async (input) => createActivePlan(input));
export const getActivePlanBuilderData = query(async () => getActivePlanBuilder());
export const addExerciseToPlan = command(addPlanExerciseSchema, async (input) =>
	addPlanExercise(input)
);
export const addPlanDay = command(addPlanDaySchema, async (input) => addActivePlanDay(input));
export const getActivePlanScheduleData = query(async () => getActivePlanSchedule());
export const savePlanSchedule = command(savePlanScheduleSchema, async (input) =>
	saveActivePlanSchedule(input)
);
