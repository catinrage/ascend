import { completeGoal, createGoal, listGoals } from '$lib/core/goals/service';
import { completeGoalSchema, createGoalSchema } from '$lib/schemas/goals';
import { command, query } from '../rpc.svelte';

export const getGoals = query(async () => listGoals());
export const addGoal = command(createGoalSchema, async (input) => createGoal(input));
export const markGoalComplete = command(completeGoalSchema, async ({ id }) => completeGoal(id));
