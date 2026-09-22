import { command, query } from '$app/server';
import { addPlanExerciseSchema, createPlanSchema } from '$lib/schemas/training';
import {
	addPlanExercise,
	createActivePlan,
	getActivePlanBuilder,
	listPlans
} from '$lib/server/training/service';

export const getPlans = query(async () => listPlans());
export const createPlan = command(createPlanSchema, async (input) => createActivePlan(input));
export const getActivePlanBuilderData = query(async () => getActivePlanBuilder());
export const addExerciseToPlan = command(addPlanExerciseSchema, async (input) =>
	addPlanExercise(input)
);
