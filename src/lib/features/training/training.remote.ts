import { command, query } from '$app/server';
import {
	addPlanDaySchema,
	addPlanExerciseSchema,
	createPlanSchema,
	duplicatePlanSchema,
	linkSupersetSchema,
	movePlanDaySchema,
	movePlannedExerciseSchema,
	planIdSchema,
	savePlanScheduleSchema,
	updatePlanDaySchema,
	updatePlanSchema,
	updatePlannedExerciseSchema
} from '$lib/schemas/training';
import { uuidSchema } from '$lib/schemas/common';
import * as plans from '$lib/server/training/plans';
import { getActivePlanSchedule, saveActivePlanSchedule } from '$lib/server/training/service';
import { getActiveWorkout, resolveToday } from '$lib/server/workouts/service';
import { getLastHomeWorkout } from '$lib/server/workouts/home';

export const getPlans = query(async () => plans.listPlanSummaries());
export const getPlanEditorData = query(uuidSchema, async (id) => plans.getPlanEditor(id));
export const createPlan = command(createPlanSchema, async (input) => plans.createPlan(input));
export const duplicatePlan = command(duplicatePlanSchema, async (input) =>
	plans.duplicatePlan(input)
);
export const savePlan = command(updatePlanSchema, async (input) => plans.updatePlan(input));
export const activateTrainingPlan = command(planIdSchema, async ({ id }) => plans.activatePlan(id));
export const archiveTrainingPlan = command(planIdSchema, async ({ id }) => plans.archivePlan(id));

export const addPlanDay = command(addPlanDaySchema, async (input) => plans.addPlanDay(input));
export const savePlanDay = command(updatePlanDaySchema, async (input) =>
	plans.updatePlanDay(input)
);
export const moveDayInPlan = command(movePlanDaySchema, async (input) => plans.movePlanDay(input));
export const removeDayFromPlan = command(planIdSchema, async ({ id }) => plans.removePlanDay(id));

export const addExerciseToPlan = command(addPlanExerciseSchema, async (input) =>
	plans.addPlanExercise(input)
);
export const savePlannedExercise = command(updatePlannedExerciseSchema, async (input) =>
	plans.updatePlannedExercise(input)
);
export const linkPlanSuperset = command(linkSupersetSchema, async (input) =>
	plans.linkSuperset(input)
);
export const moveExerciseInPlan = command(movePlannedExerciseSchema, async (input) =>
	plans.movePlannedExercise(input)
);
export const removeExerciseFromPlan = command(planIdSchema, async ({ id }) =>
	plans.removePlannedExercise(id)
);

export const getActivePlanScheduleData = query(async () => getActivePlanSchedule());
export const savePlanSchedule = command(savePlanScheduleSchema, async (input) =>
	saveActivePlanSchedule(input)
);

export const getTrainOverview = query(async () => {
	const [overview, today, activeWorkout] = await Promise.all([
		plans.getActivePlanOverview(),
		resolveToday(),
		getActiveWorkout()
	]);
	return {
		overview,
		nextDayId: today.nextDay?.id ?? null,
		restDay: today.restDay,
		activeWorkout: activeWorkout
			? { id: activeWorkout.id, kind: activeWorkout.kind, startedAt: activeWorkout.startedAt }
			: null,
		lastHomeWorkout: getLastHomeWorkout()
	};
});
