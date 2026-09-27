import { describe, expect, it } from 'vitest';
import { ascendAdditions } from './ascend-additions';
import { exerciseCatalog as catalog, upstreamCatalog } from './catalog';
import { catalogMeasure } from './plan';

// Every movement in the coach's Month 1 plan (September 2026), by library name.
const month1 = [
	'Wide-Grip Lat Pulldown',
	'Leverage Iso Row',
	'Lying T-Bar Row',
	'Standing One-Arm Cable Curl',
	'Concentration Curls',
	'Hammer Curls',
	'Band Chin Tuck',
	'Cow Stretch',
	'Cat Stretch',
	'Dumbbell Bench Press',
	'Pushups',
	'Incline Dumbbell Press',
	'Incline Dumbbell Flyes',
	'Triceps Pushdown',
	'Dips - Triceps Version',
	'Dip Machine',
	'Single-Arm Rope Face Pull',
	'Face Pull',
	'Reverse Machine Flyes',
	'Reverse Flyes',
	'Machine Lateral Raise',
	'Front Cable Raise',
	'Machine Shoulder (Military) Press',
	'Dead Hang',
	'Scapular Pulldown',
	'Seated Calf Raise',
	'Single-Leg Leg Extension',
	'Leg Extensions',
	'Thigh Adductor',
	'Thigh Abductor',
	'Lying Leg Curls',
	'Machine Hip Thrust',
	'Hyperextensions (Back Extensions)'
];

// What the owner does at home on off-gym days, and whether each is timed or counted.
const home: [name: string, measure: 'duration' | 'reps'][] = [
	['Plank', 'duration'],
	['Dead Bug', 'reps'],
	['Bird Dog', 'reps'],
	['Glute Bridge', 'reps'],
	['Bodyweight Squat', 'reps'],
	['Bodyweight Lunge', 'reps'],
	['Wall Push-Up', 'reps'],
	['Knee Push-Up', 'reps'],
	['Doorway Chest Stretch', 'duration'],
	['Anterior Shoulder Stretch', 'duration'],
	['Scapular Retraction', 'reps'],
	['Cat Stretch', 'reps'],
	['Cow Stretch', 'reps'],
	['Cat-Cow Stretch', 'reps']
];

describe('Ascend library additions', () => {
	it('never reuse an upstream name or id', () => {
		const names = new Set(upstreamCatalog.map((exercise) => exercise.name.toLowerCase()));
		const ids = new Set(upstreamCatalog.map((exercise) => exercise.id));
		for (const addition of ascendAdditions) {
			expect(names.has(addition.name.toLowerCase()), addition.name).toBe(false);
			expect(ids.has(addition.id), addition.name).toBe(false);
		}
	});

	it('only reference muscles the library already defines', () => {
		const muscles = new Set(
			upstreamCatalog.flatMap((exercise) => [
				...exercise.primaryMuscles,
				...exercise.secondaryMuscles
			])
		);
		for (const addition of ascendAdditions) {
			for (const muscle of [...addition.primaryMuscles, ...addition.secondaryMuscles]) {
				expect(muscles.has(muscle), `${addition.name}: ${muscle}`).toBe(true);
			}
		}
	});

	it('include movements the owner asked for that free-exercise-db lacks', () => {
		const names = new Set(catalog.map((exercise) => exercise.name));
		expect(['Prone Swimmers'].filter((name) => !names.has(name))).toEqual([]);
	});

	it('include every home exercise, timed or counted as it is done', () => {
		const byName = new Map(catalog.map((exercise) => [exercise.name, exercise]));
		const found = home.map(([name]) => {
			const exercise = byName.get(name);
			return [name, exercise ? catalogMeasure(exercise) : 'missing'];
		});
		expect(found).toEqual(home);
	});

	it('describe the cat and cow stretches as moves, not holds', () => {
		const byName = new Map(catalog.map((exercise) => [exercise.name, exercise]));
		for (const name of ['Cat Stretch', 'Cow Stretch', 'Cat-Cow Stretch']) {
			expect(byName.get(name)?.instructions, name).not.toMatch(/hold/i);
		}
	});

	it("cover every movement in the coach's Month 1 plan", () => {
		const names = new Set(catalog.map((exercise) => exercise.name));
		expect(month1.filter((name) => !names.has(name))).toEqual([]);
	});
});
