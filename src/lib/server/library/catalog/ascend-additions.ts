// Exercises that free-exercise-db lacks but real coach plans use. Hand-maintained;
// ids are fixed so installs stay idempotent. Bump EXERCISE_LIBRARY_VERSION when adding.
import type { CatalogExercise } from './plan';

export const ascendAdditions: CatalogExercise[] = [
	{
		id: 'e97b28d9-dd9d-494b-a017-24f81e4fdeae',
		libraryId: 'ascend:single-arm-rope-face-pull',
		name: 'Single-Arm Rope Face Pull',
		category: 'strength',
		equipmentCategory: 'cable',
		loadType: 'cable',
		level: 'beginner',
		mechanic: 'isolation',
		force: 'pull',
		defaultRestSeconds: 90,
		instructions: [
			'Set a cable pulley at upper-chest to face height and hold one end of a rope with one hand.',
			'Stand side-on or facing the stack with a slight bend in the knees and the arm extended.',
			'Pull the rope toward your face, leading with the elbow high and rotating the hand back at the end.',
			'Squeeze the rear shoulder, then return slowly. Finish all reps, then switch arms.'
		].join('\n'),
		primaryMuscles: ['Shoulders'],
		secondaryMuscles: ['Traps', 'Middle Back']
	},
	{
		id: 'a30aeb44-f4d1-443a-acd5-387127225656',
		libraryId: 'ascend:cow-stretch',
		name: 'Cow Stretch',
		category: 'stretching',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: null,
		force: 'static',
		defaultRestSeconds: 30,
		instructions: [
			'Start on hands and knees with wrists under shoulders and knees under hips.',
			'Inhale, let the belly drop toward the floor and lift the chest and tailbone so the spine arches.',
			'Look slightly forward without cranking the neck, then return to neutral.',
			'Often alternated with the Cat Stretch (rounding the spine) as the cat-cow sequence.'
		].join('\n'),
		primaryMuscles: ['Lower Back'],
		secondaryMuscles: ['Abdominals']
	},
	{
		id: '49064dd0-4280-4d12-9dce-a20c70cd753f',
		libraryId: 'ascend:machine-lateral-raise',
		name: 'Machine Lateral Raise',
		category: 'strength',
		equipmentCategory: 'machine_stack',
		loadType: 'machine_stack',
		level: 'beginner',
		mechanic: 'isolation',
		force: 'push',
		defaultRestSeconds: 90,
		instructions: [
			'Adjust the seat so the pivot points line up with your shoulders and the pads rest on the outside of the upper arms.',
			'Raise the arms out to the sides until they are about parallel to the floor.',
			'Pause briefly at the top, then lower under control without letting the stack rest.'
		].join('\n'),
		primaryMuscles: ['Shoulders'],
		secondaryMuscles: []
	},
	{
		id: '58efc294-ef24-4c1c-80db-43110272b678',
		libraryId: 'ascend:dead-hang',
		name: 'Dead Hang',
		category: 'strength',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: null,
		force: 'static',
		defaultRestSeconds: 90,
		instructions: [
			'Grip a pull-up bar with hands about shoulder-width apart.',
			'Hang with arms straight and the body relaxed and still, feet off the floor.',
			'Breathe steadily and hold for the prescribed time, then step down under control.'
		].join('\n'),
		primaryMuscles: ['Forearms'],
		secondaryMuscles: ['Lats', 'Shoulders']
	},
	{
		id: '463e2a34-6242-4671-a0d4-f5d24a204498',
		libraryId: 'ascend:scapular-pulldown',
		name: 'Scapular Pulldown',
		category: 'strength',
		equipmentCategory: 'cable',
		loadType: 'cable',
		level: 'beginner',
		mechanic: 'isolation',
		force: 'pull',
		defaultRestSeconds: 60,
		instructions: [
			'Sit at a lat pulldown machine and hold the bar with straight arms.',
			'Without bending the elbows, pull the shoulder blades down and slightly back, moving the bar a few centimetres.',
			'Hold briefly, then let the shoulder blades rise slowly back to the start.'
		].join('\n'),
		primaryMuscles: ['Lats'],
		secondaryMuscles: ['Middle Back', 'Traps']
	},
	{
		id: 'f06c86b1-7cd3-4c70-b6b8-6e6f91119289',
		libraryId: 'ascend:band-chin-tuck',
		name: 'Band Chin Tuck',
		category: 'strength',
		equipmentCategory: 'band',
		loadType: 'other',
		level: 'beginner',
		mechanic: 'isolation',
		force: 'pull',
		defaultRestSeconds: 30,
		instructions: [
			'Loop a light resistance band behind the head and hold the ends in front of you, or anchor it behind you at head height.',
			'Keeping the eyes level, draw the head straight back to make a "double chin" against the band.',
			'Hold for a second, then return slowly. Do not tilt the head up or down.'
		].join('\n'),
		primaryMuscles: ['Neck'],
		secondaryMuscles: []
	},
	{
		id: '6075f2c0-bd0d-4fcc-be47-7107cd49c3f8',
		libraryId: 'ascend:machine-hip-thrust',
		name: 'Machine Hip Thrust',
		category: 'strength',
		equipmentCategory: 'plate_loaded_machine',
		loadType: 'plate_loaded_machine',
		level: 'beginner',
		mechanic: 'compound',
		force: 'push',
		defaultRestSeconds: 120,
		instructions: [
			'Sit in the hip thrust machine with the upper back against the pad and the belt or pad across the hips.',
			'Place feet flat, about hip-width, so the shins are vertical at the top.',
			'Drive through the heels to lift the hips until the body is straight from shoulders to knees, squeezing the glutes.',
			'Lower under control and repeat.'
		].join('\n'),
		primaryMuscles: ['Glutes'],
		secondaryMuscles: ['Hamstrings']
	},
	{
		id: 'e4eea0a6-e320-4525-905b-eff0ac5dbed0',
		libraryId: 'ascend:prone-swimmers',
		name: 'Prone Swimmers',
		category: 'strength',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: 'isolation',
		force: 'pull',
		defaultRestSeconds: 60,
		instructions: [
			'Lie face down with the forehead just off the floor and the arms stretched overhead, thumbs up.',
			'Lift the arms and chest slightly, squeezing the shoulder blades back and down.',
			'Keeping the arms off the floor, sweep them out to the sides and down until the hands reach the lower back, turning the palms up as the elbows bend.',
			'Reverse the path back overhead under control. Keep the neck long and the lower back relaxed.'
		].join('\n'),
		primaryMuscles: ['Shoulders', 'Middle Back'],
		secondaryMuscles: ['Traps', 'Lower Back']
	}
];
