import { command, query } from '$app/server';
import { completeGoalSchema, createGoalSchema } from '$lib/schemas/goals';
import { completeGoal, createGoal, listGoals } from '$lib/server/goals/service';
export const getGoals = query(async () => listGoals());
export const addGoal = command(createGoalSchema, async (input) => createGoal(input));
export const markGoalComplete = command(completeGoalSchema, async ({ id }) => completeGoal(id));
