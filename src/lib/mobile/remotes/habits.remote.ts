import { command, query } from '../rpc.svelte';
import { checkHabitSchema, saveHabitSchema } from '$lib/schemas/habits';
import { listHabits, saveHabit, checkHabit } from '$lib/core/habits/service';

export const getHabits = query(() => listHabits());
export const putHabit = command(saveHabitSchema, (input) => saveHabit(input));
export const setHabitCheckin = command(checkHabitSchema, (input) => checkHabit(input));
