import { describe, expect, it } from 'vitest';
import { searchExercises, type SearchableExercise } from './exercise-search';

const library: SearchableExercise[] = [
	{
		id: '1',
		name: 'Barbell Bench Press - Medium Grip',
		category: 'strength',
		equipmentCategory: 'barbell',
		primaryMuscles: ['Chest'],
		secondaryMuscles: ['Triceps']
	},
	{
		id: '2',
		name: 'Dumbbell Bench Press',
		category: 'strength',
		equipmentCategory: 'dumbbell',
		primaryMuscles: ['Chest'],
		secondaryMuscles: []
	},
	{
		id: '3',
		name: 'Wide-Grip Lat Pulldown',
		category: 'strength',
		equipmentCategory: 'cable',
		primaryMuscles: ['Lats'],
		secondaryMuscles: ['Biceps']
	},
	{
		id: '4',
		name: 'Chest Stretch On Stability Ball',
		category: 'stretching',
		equipmentCategory: 'stability_ball',
		primaryMuscles: ['Chest'],
		secondaryMuscles: []
	},
	{
		id: '5',
		name: 'Lateral Raise',
		category: 'strength',
		equipmentCategory: 'dumbbell',
		primaryMuscles: ['Shoulders'],
		secondaryMuscles: []
	}
];

const names = (result: ReturnType<typeof searchExercises>) => result.items.map((item) => item.name);

describe('searchExercises', () => {
	it('matches every word of the query in any order', () => {
		expect(names(searchExercises(library, 'press bench dumbbell'))).toEqual([
			'Dumbbell Bench Press'
		]);
	});

	it('ranks name prefixes and word starts above loose substring matches', () => {
		expect(names(searchExercises(library, 'lat'))).toEqual([
			'Lateral Raise',
			'Wide-Grip Lat Pulldown'
		]);
	});

	it('finds exercises by muscle and equipment words', () => {
		expect(names(searchExercises(library, 'chest dumbbell'))).toEqual(['Dumbbell Bench Press']);
		expect(names(searchExercises(library, 'biceps'))).toEqual(['Wide-Grip Lat Pulldown']);
	});

	it('applies category, muscle and equipment filters', () => {
		expect(names(searchExercises(library, '', { category: 'stretching' }))).toEqual([
			'Chest Stretch On Stability Ball'
		]);
		expect(names(searchExercises(library, '', { muscle: 'Chest', equipment: 'barbell' }))).toEqual([
			'Barbell Bench Press - Medium Grip'
		]);
	});

	it('keeps the given order when there is no query', () => {
		const reversed = [...library].reverse();
		expect(names(searchExercises(reversed, ''))).toEqual(reversed.map((item) => item.name));
	});

	it('limits results and reports the full match count', () => {
		const result = searchExercises(library, '', {}, 2);
		expect(result.items).toHaveLength(2);
		expect(result.total).toBe(5);
	});
});
