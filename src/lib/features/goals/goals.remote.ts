import { command, query } from '$app/server';
import { createGoalSchema } from '$lib/schemas/goals';
import { createGoal, listGoals } from '$lib/server/goals/service';
export const getGoals = query(async () => listGoals());
export const addGoal = command(createGoalSchema, async (input) => createGoal(input));
