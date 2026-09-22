import { command, query } from '$app/server';
import {
	addPlanDaySchema,
	addPlanExerciseSchema,
	createPlanSchema,
	movePlanDaySchema,
	movePlannedExerciseSchema,
	planIdSchema,
	savePlanScheduleSchema,
	updateActivePlanSchema,
	updatePlanDaySchema
} from '$lib/schemas/training';
import {
	activatePlan,
	addPlanExercise,
	addActivePlanDay,
	archivePlan,
	createActivePlan,
	getActivePlanBuilder,
	getActivePlanSchedule,
	listPlans,
	movePlanDay,
	movePlannedExercise,
	removePlanDay,
	removePlannedExercise,
	updateActivePlan,
	updatePlanDay,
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
export const saveActivePlan = command(updateActivePlanSchema, async (input) =>
	updateActivePlan(input)
);
export const archiveTrainingPlan = command(planIdSchema, async ({ id }) => archivePlan(id));
export const activateTrainingPlan = command(planIdSchema, async ({ id }) => activatePlan(id));
export const moveExerciseInPlan = command(movePlannedExerciseSchema, async (input) =>
	movePlannedExercise(input)
);
export const removeExerciseFromPlan = command(planIdSchema, async ({ id }) =>
	removePlannedExercise(id)
);
export const savePlanDay = command(updatePlanDaySchema, async (input) => updatePlanDay(input));
export const moveDayInPlan = command(movePlanDaySchema, async (input) => movePlanDay(input));
export const removeDayFromPlan = command(planIdSchema, async ({ id }) => removePlanDay(id));
