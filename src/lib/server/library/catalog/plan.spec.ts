import { describe, expect, it } from 'vitest';
import { planLibraryInstall, type CatalogExercise } from './plan';

const bench: CatalogExercise = {
	id: '43c1b8eb-5e52-53ab-85fe-a67004330d45',
	libraryId: 'fedb:Bench',
	name: 'Barbell Bench Press',
	category: 'strength',
	equipmentCategory: 'barbell',
	loadType: 'barbell',
	level: 'beginner',
	mechanic: 'compound',
	force: 'push',
	defaultRestSeconds: 120,
	instructions: 'Lower the bar.\nPress it up.',
	primaryMuscles: ['Chest'],
	secondaryMuscles: ['Shoulders', 'Triceps']
};
const curl: CatalogExercise = {
	...bench,
	id: '5b1f0c1e-8d0a-5f0e-9a55-2d8b1a1c9e01',
	libraryId: 'fedb:Curl',
	name: 'Dumbbell Curl',
	loadType: 'dumbbell_per_hand',
	primaryMuscles: ['Biceps'],
	secondaryMuscles: []
};

let counter = 0;
const newId = () => `generated-${++counter}`;

describe('planLibraryInstall', () => {
	it('adds every catalog exercise with weighted muscle links into an empty library', () => {
		counter = 0;
		const plan = planLibraryInstall([bench], { exercises: [], muscles: [] }, newId, 1000);

		expect(plan.exercises).toHaveLength(1);
		expect(plan.exercises[0]).toMatchObject({
			id: bench.id,
			libraryId: 'fedb:Bench',
			name: 'Barbell Bench Press',
			loadType: 'barbell',
			instructions: 'Lower the bar.\nPress it up.',
			active: 1,
			createdAt: 1000
		});
		expect(plan.muscles.map((muscle) => muscle.name)).toEqual(['Chest', 'Shoulders', 'Triceps']);
		const chestId = plan.muscles.find((muscle) => muscle.name === 'Chest')!.id;
		expect(plan.links).toContainEqual({
			exerciseId: bench.id,
			muscleId: chestId,
			role: 'primary',
			contribution: 1
		});
		expect(plan.links.filter((link) => link.role === 'secondary')).toHaveLength(2);
		expect(plan.links.every((link) => link.role === 'primary' || link.contribution === 0.5)).toBe(
			true
		);
	});

	it('never duplicates or overwrites exercises that already exist', () => {
		const plan = planLibraryInstall(
			[bench, curl],
			{
				exercises: [
					{ name: 'barbell bench press', libraryId: null },
					{ name: 'Renamed Curl', libraryId: 'fedb:Curl' }
				],
				muscles: []
			},
			newId,
			1000
		);

		expect(plan.exercises).toEqual([]);
		expect(plan.skipped).toBe(2);
	});

	it('reuses existing muscles regardless of letter case', () => {
		const plan = planLibraryInstall(
			[curl],
			{ exercises: [], muscles: [{ id: 'existing-biceps', name: 'biceps' }] },
			newId,
			1000
		);

		expect(plan.muscles).toEqual([]);
		expect(plan.links).toEqual([
			{ exerciseId: curl.id, muscleId: 'existing-biceps', role: 'primary', contribution: 1 }
		]);
	});
});
