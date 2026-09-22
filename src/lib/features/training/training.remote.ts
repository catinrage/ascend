import { command, query } from '$app/server';
import { createPlanSchema } from '$lib/schemas/training';
import { createActivePlan, listPlans } from '$lib/server/training/service';

export const getPlans = query(async () => listPlans());
export const createPlan = command(createPlanSchema, async (input) => createActivePlan(input));
