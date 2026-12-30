import { command, query } from '../rpc.svelte';
import {
	checkHabitSchema,
	saveHabitSchema,
	habitZone,
	batchHabits,
	habitOrder,
	pauseHabits,
	habitAlerts
} from '$lib/schemas/habits';
import {
	habitData,
	saveHabit,
	checkHabit,
	saveMany,
	orderHabits,
	vacation,
	saveAlerts
} from '$lib/core/habits/service';
export const getHabits = query(habitZone, async (zone) => habitData(zone));
export const putHabit = command(saveHabitSchema, async (input) => saveHabit(input));
export const setHabitCheckin = command(checkHabitSchema, async (input) => checkHabit(input));
export const addRoutine = command(batchHabits, async (rows) => saveMany(rows));
export const reorderHabits = command(habitOrder, async (ids) => orderHabits(ids));
export const pauseRoutine = command(pauseHabits, async (input) => vacation(input));
export const setReminders = command(habitAlerts, async (input) => saveAlerts(input));
