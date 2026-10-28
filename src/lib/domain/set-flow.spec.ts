import { describe, expect, it } from 'vitest';
import {
	exerciseStatus,
	nextExercise,
	otherOpenExercises,
	stepValue,
	suggestNextSet,
	weightStepG,
	supersetStep,
	type FlowExercise
} from './set-flow';

const set = (displayWeightG: number | null, reps: number | null, durationSeconds = null) => ({
	displayWeightG,
	reps,
	durationSeconds
});
const target = { setCount: 3, minReps: 10, maxReps: 12 };
const exercise = (id: string, sets: number, extra: Partial<FlowExercise> = {}): FlowExercise => ({
	id,
	name: id,
	isSkipped: 0,
	target,
	sets: Array.from({ length: sets }),
	...extra
});

describe('suggestNextSet', () => {
	it('repeats the set just done', () => {
		expect(suggestNextSet([set(10_000, 12), set(12_500, 10)], [set(5000, 8)], target)).toEqual({
			weightG: 12_500,
			reps: 10,
			durationSeconds: null,
			sides: null
		});
	});

	it('starts from last session before the first set', () => {
		expect(suggestNextSet([], [set(10_000, 12), set(10_000, 11)], target)).toEqual({
			weightG: 10_000,
			reps: 12,
			durationSeconds: null,
			sides: null
		});
	});

	it('falls back to the top of the target range with no weight', () => {
		expect(suggestNextSet([], [], target)).toEqual({
			weightG: null,
			reps: 12,
			durationSeconds: null,
			sides: null
		});
	});

	it('suggests the target time for timed exercises', () => {
		expect(
			suggestNextSet([], [], { setCount: 3, minReps: null, maxReps: null, durationSeconds: 30 })
		).toEqual({ weightG: null, reps: null, durationSeconds: 30, sides: null });
	});

	it('carries each side of a one-sided set forward', () => {
		const sides = {
			right: { weightG: 10_000, reps: 10, durationSeconds: null },
			left: { weightG: 5_000, reps: 12, durationSeconds: null }
		};
		expect(suggestNextSet([{ ...set(10_000, 10), sides }], [], target).sides).toEqual(sides);
	});

	it('leaves an unloaded set without a weight', () => {
		expect(suggestNextSet([set(0, 15)], [], null).weightG).toBeNull();
	});
});

describe('stepping values', () => {
	it('steps dumbbells by 1 kg and everything else by 2.5 kg', () => {
		expect(weightStepG('dumbbell_per_hand')).toBe(1000);
		expect(weightStepG('machine_stack')).toBe(2500);
	});

	it('steps up and down without going below zero', () => {
		expect(stepValue('10', 2.5, 1)).toBe('12.5');
		expect(stepValue('1', 2.5, -1)).toBe('0');
		expect(stepValue('', 1, 1)).toBe('1');
		expect(stepValue('7,5', 2.5, 1)).toBe('10');
	});
});

describe('exercise progress', () => {
	it('is done once the target sets are logged, counting unsynced ones', () => {
		expect(exerciseStatus(exercise('a', 2), {})).toBe('started');
		expect(exerciseStatus(exercise('a', 2), { a: 1 })).toBe('done');
		expect(exerciseStatus(exercise('a', 0), {})).toBe('todo');
		expect(exerciseStatus(exercise('a', 1, { isSkipped: 1 }), {})).toBe('skipped');
	});

	it('suggests the next unfinished planned exercise after the current one', () => {
		const exercises = [
			exercise('a', 0),
			exercise('b', 3),
			exercise('c', 3),
			exercise('d', 0, { isSkipped: 1 }),
			exercise('e', 1),
			exercise('x', 0, { planned: false })
		];
		expect(nextExercise(exercises, 'c', {})?.id).toBe('e');
		expect(nextExercise(exercises, 'e', {})?.id).toBe('a');
		expect(nextExercise(exercises, 'x', {})?.id).toBe('a');
	});

	it('suggests nothing when every planned exercise is finished', () => {
		expect(nextExercise([exercise('a', 3), exercise('b', 3)], 'b', {})).toBeNull();
	});

	it('offers every other unfinished exercise to do instead, in plan order', () => {
		const exercises = [
			exercise('a', 0),
			exercise('b', 3),
			exercise('c', 1),
			exercise('d', 0, { isSkipped: 1 }),
			exercise('e', 0),
			exercise('x', 0, { planned: false }),
			exercise('y', 1, { planned: false, target: null })
		];
		const ids = (list: FlowExercise[]) => list.map((item) => item.id);
		expect(ids(otherOpenExercises(exercises, 'a', {}))).toEqual(['c', 'e', 'x']);
		expect(ids(otherOpenExercises(exercises, 'a', {}, 'c'))).toEqual(['e', 'x']);
		expect(ids(otherOpenExercises(exercises, 'c', { e: 3 }))).toEqual(['a', 'x']);
	});
});

describe('supersetStep', () => {
	const exercise = (id: string, sets: number, supersetGroup: string | null = 'ab') => ({
		id,
		name: id,
		isSkipped: 0,
		supersetGroup,
		target: { setCount: 3, minReps: 8, maxReps: 12 },
		sets: Array.from({ length: sets }, () => ({}))
	});

	it('goes straight to the partner after a set, without rest', () => {
		const step = supersetStep([exercise('a', 1), exercise('b', 0)], 'a', {});
		expect(step).toMatchObject({ next: { id: 'b' }, rest: false });
	});

	it('rests after the round, then starts the next one from the top', () => {
		const step = supersetStep([exercise('a', 1), exercise('b', 1)], 'b', {});
		expect(step).toMatchObject({ next: { id: 'a' }, rest: true });
	});

	it('goes round a tri-set in plan order', () => {
		const exercises = [exercise('a', 1), exercise('b', 1), exercise('c', 0)];
		expect(supersetStep(exercises, 'b', {})?.next.id).toBe('c');
	});

	it('counts sets still waiting to sync', () => {
		expect(supersetStep([exercise('a', 0), exercise('b', 0)], 'a', { a: 1 })?.next.id).toBe('b');
	});

	it('lets the last open exercise carry on alone', () => {
		expect(supersetStep([exercise('a', 3), exercise('b', 2)], 'b', {})).toBeNull();
		expect(supersetStep([exercise('a', 1, null), exercise('b', 0, null)], 'a', {})).toBeNull();
	});
});
