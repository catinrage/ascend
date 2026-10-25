// Display labels for exercise catalog values.

export const EXERCISE_CATEGORIES = [
	['strength', 'Strength'],
	['powerlifting', 'Powerlifting'],
	['olympic_weightlifting', 'Olympic'],
	['strongman', 'Strongman'],
	['plyometrics', 'Plyometrics'],
	['cardio', 'Cardio'],
	['stretching', 'Stretching']
] as const;

export const EQUIPMENT_CATEGORIES = [
	['barbell', 'Barbell'],
	['ez_bar', 'EZ bar'],
	['trap_bar', 'Trap bar'],
	['smith', 'Smith machine'],
	['dumbbell', 'Dumbbell'],
	['kettlebell', 'Kettlebell'],
	['cable', 'Cable'],
	['machine_stack', 'Machine'],
	['plate_loaded_machine', 'Plate-loaded machine'],
	['bodyweight', 'Bodyweight'],
	['band', 'Band'],
	['medicine_ball', 'Medicine ball'],
	['stability_ball', 'Stability ball'],
	['foam_roller', 'Foam roller'],
	['other', 'Other']
] as const;

export const LOAD_TYPES = [
	['barbell', 'Barbell'],
	['dumbbell_per_hand', 'Dumbbell per hand'],
	['machine_stack', 'Machine stack'],
	['plate_loaded_machine', 'Plate-loaded machine'],
	['bodyweight', 'Bodyweight'],
	['bodyweight_plus_weight', 'Bodyweight + weight'],
	['bodyweight_assisted', 'Assisted (machine or band)'],
	['cable', 'Cable'],
	['fixed_weight', 'Fixed weight'],
	['other', 'Other']
] as const;

const lookup = (pairs: readonly (readonly [string, string])[]) => new Map(pairs);
const categoryLabels = lookup(EXERCISE_CATEGORIES);
const equipmentLabels = lookup(EQUIPMENT_CATEGORIES);
const loadTypeLabels = lookup(LOAD_TYPES);

export const categoryLabel = (value: string | null | undefined) =>
	(value && categoryLabels.get(value)) ?? 'Custom';
export const equipmentLabel = (value: string | null | undefined) =>
	(value && equipmentLabels.get(value)) ?? null;
export const loadTypeLabel = (value: string | null | undefined) =>
	(value && loadTypeLabels.get(value)) ?? 'Other';
export const levelLabel = (value: string | null | undefined) =>
	value ? value[0].toUpperCase() + value.slice(1) : null;
