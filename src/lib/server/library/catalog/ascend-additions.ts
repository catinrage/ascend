// Exercises that free-exercise-db lacks but real coach plans use. Hand-maintained;
// ids are fixed so installs stay idempotent. Bump EXERCISE_LIBRARY_VERSION when adding.
import type { CatalogExercise } from './plan';

/** Fixes to free-exercise-db entries, by library id. Applied by catalog.ts. */
export const upstreamCorrections: Record<string, Partial<CatalogExercise>> = {
	// Done for reps with the breath, not held (see catalogMeasure).
	'fedb:Cat_Stretch': {
		instructions: [
			'Start on hands and knees with wrists under shoulders and knees under hips.',
			'Exhale, pull the belly in and round the spine up toward the ceiling, letting the head drop.',
			'Inhale and return to a flat back.',
			'Often alternated with the Cow Stretch (arching the spine) as the cat-cow sequence.'
		].join('\n')
	}
};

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
		id: 'c7d3e0a1-5b8f-4e2a-9c61-2f4a8d7b3e19',
		libraryId: 'ascend:cat-cow-stretch',
		name: 'Cat-Cow Stretch',
		category: 'stretching',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: null,
		force: 'static',
		defaultRestSeconds: 30,
		instructions: [
			'Start on hands and knees with wrists under shoulders and knees under hips.',
			'Inhale into cow: let the belly drop and lift the chest and tailbone so the spine arches.',
			'Exhale into cat: pull the belly in and round the spine, letting the head drop.',
			'Move slowly with the breath. One cow plus one cat counts as one rep.'
		].join('\n'),
		primaryMuscles: ['Lower Back'],
		secondaryMuscles: ['Abdominals', 'Middle Back']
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
	},
	// Home exercises for off-gym days (September 2026), alongside the library's Plank,
	// Dead Bug and Bodyweight Squat.
	{
		id: '6efdc75f-88f0-431b-b22d-f9d8155f5805',
		libraryId: 'ascend:bird-dog',
		name: 'Bird Dog',
		category: 'strength',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: 'compound',
		force: 'pull',
		defaultRestSeconds: 60,
		instructions: [
			'Start on hands and knees with wrists under shoulders, knees under hips and the back flat.',
			'Brace the abs and reach one arm forward while extending the opposite leg straight back, until both line up with the body.',
			'Keep the hips level and the lower back still. Pause for a breath, then return under control.',
			'Switch sides each rep, or finish one side before the other.'
		].join('\n'),
		primaryMuscles: ['Abdominals', 'Lower Back'],
		secondaryMuscles: ['Glutes', 'Shoulders']
	},
	{
		id: '91956254-7d98-45b5-991e-05ed746e928a',
		libraryId: 'ascend:glute-bridge',
		name: 'Glute Bridge',
		category: 'strength',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: 'isolation',
		force: 'push',
		defaultRestSeconds: 60,
		instructions: [
			'Lie on your back with the knees bent, feet flat and hip-width apart, and arms by your sides.',
			'Brace the abs and drive through the heels to lift the hips until the body is straight from shoulders to knees.',
			'Squeeze the glutes at the top without arching the lower back, then lower slowly.'
		].join('\n'),
		primaryMuscles: ['Glutes'],
		secondaryMuscles: ['Hamstrings']
	},
	{
		id: '8092a99d-dad9-44f8-95b8-70eb239b1e61',
		libraryId: 'ascend:bodyweight-lunge',
		name: 'Bodyweight Lunge',
		category: 'strength',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: 'compound',
		force: 'push',
		defaultRestSeconds: 90,
		instructions: [
			'Stand tall with feet hip-width apart, hands on the hips.',
			'Step forward and lower until both knees are bent to about 90 degrees, the back knee just above the floor.',
			'Keep the torso upright and the front knee in line with the foot.',
			'Push through the front heel to return to standing. Alternate legs or finish one side first.'
		].join('\n'),
		primaryMuscles: ['Quadriceps'],
		secondaryMuscles: ['Glutes', 'Hamstrings']
	},
	{
		id: 'cc2a2779-f2ab-40dc-9fd3-c9c1e0f68b80',
		libraryId: 'ascend:wall-push-up',
		name: 'Wall Push-Up',
		category: 'strength',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: 'compound',
		force: 'push',
		defaultRestSeconds: 60,
		instructions: [
			'Stand facing a wall, about one arm length away, and place the hands on it at shoulder height, a little wider than the shoulders.',
			'Keeping the body straight from head to heels, bend the elbows and lower the chest toward the wall.',
			'Press back to straight arms. Step the feet further back to make it harder.'
		].join('\n'),
		primaryMuscles: ['Chest'],
		secondaryMuscles: ['Shoulders', 'Triceps']
	},
	{
		id: 'e125523c-bd3a-4e49-9155-b56d75fc554d',
		libraryId: 'ascend:knee-push-up',
		name: 'Knee Push-Up',
		category: 'strength',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: 'compound',
		force: 'push',
		defaultRestSeconds: 90,
		instructions: [
			'Start in a push-up position with the knees on a mat and the hands a little wider than the shoulders.',
			'Brace the abs so the body stays straight from head to knees.',
			'Lower the chest toward the floor with the elbows at about 45 degrees to the body, then press back up.'
		].join('\n'),
		primaryMuscles: ['Chest'],
		secondaryMuscles: ['Shoulders', 'Triceps']
	},
	{
		id: '70da7839-e27a-4dc4-94eb-ec55c047cdd6',
		libraryId: 'ascend:doorway-chest-stretch',
		name: 'Doorway Chest Stretch',
		category: 'stretching',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: 'isolation',
		force: 'static',
		defaultRestSeconds: 30,
		instructions: [
			'Stand in a doorway and rest the forearms on the frame with the elbows bent to about 90 degrees at shoulder height.',
			'Step one foot forward and gently lean through the doorway until you feel a stretch across the chest and front of the shoulders.',
			'Keep the shoulders down and the abs lightly braced. Breathe and hold without pushing into pain.',
			'Raise or lower the elbows a little to shift the stretch.'
		].join('\n'),
		primaryMuscles: ['Chest'],
		secondaryMuscles: ['Shoulders']
	},
	{
		id: '37fb2a08-2061-4d2d-bd9f-48087324fd3d',
		libraryId: 'ascend:anterior-shoulder-stretch',
		name: 'Anterior Shoulder Stretch',
		category: 'stretching',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: 'isolation',
		force: 'static',
		defaultRestSeconds: 30,
		instructions: [
			'Stand with your back to a table or counter and place both hands on its edge behind you, fingers pointing back.',
			'Keeping the chest up and the shoulders back and down, slowly bend the knees until you feel a stretch in the front of the shoulders.',
			'Breathe and hold. Ease off if you feel pinching in the joint.',
			'Without a table, clasp the hands behind the back and gently lift them away from the body.'
		].join('\n'),
		primaryMuscles: ['Shoulders'],
		secondaryMuscles: ['Chest', 'Biceps']
	},
	{
		id: '5f5d5f83-adc0-4370-86ad-a95eb5da915d',
		libraryId: 'ascend:scapular-retraction',
		name: 'Scapular Retraction',
		category: 'strength',
		equipmentCategory: 'bodyweight',
		loadType: 'bodyweight',
		level: 'beginner',
		mechanic: 'isolation',
		force: 'pull',
		defaultRestSeconds: 60,
		instructions: [
			'Stand or sit tall with the arms relaxed at your sides.',
			'Without shrugging, squeeze the shoulder blades back and together as if holding a pencil between them.',
			'Hold for 2–3 seconds, then release slowly. Keep the neck relaxed and the ribs down.'
		].join('\n'),
		primaryMuscles: ['Middle Back'],
		secondaryMuscles: ['Traps']
	},
	{
		id: '0db8e76f-b5ac-4ee0-917c-ce2d42371d60',
		libraryId: 'ascend:assisted-dip-machine',
		name: 'Assisted Dip Machine',
		category: 'strength',
		equipmentCategory: 'machine_stack',
		loadType: 'bodyweight_assisted',
		level: 'beginner',
		mechanic: 'compound',
		force: 'push',
		defaultRestSeconds: 90,
		instructions: [
			'Set the assistance weight: the more you pick, the more the machine lifts you. Less weight is harder.',
			'Kneel or stand on the pad and grip the dip handles with arms straight and the body upright.',
			'Lower until the elbows reach about 90 degrees, keeping them tucked back to work the triceps.',
			'Press back up to straight arms without locking out hard. Drop the assistance as you get stronger.'
		].join('\n'),
		primaryMuscles: ['Triceps'],
		secondaryMuscles: ['Chest', 'Shoulders']
	},
	{
		id: '54870610-7634-48a1-9fd8-85467153aa7a',
		libraryId: 'ascend:assisted-pull-up-machine',
		name: 'Assisted Pull-Up Machine',
		category: 'strength',
		equipmentCategory: 'machine_stack',
		loadType: 'bodyweight_assisted',
		level: 'beginner',
		mechanic: 'compound',
		force: 'pull',
		defaultRestSeconds: 90,
		instructions: [
			'Set the assistance weight: the more you pick, the more the machine lifts you. Less weight is harder.',
			'Kneel or stand on the pad and take a shoulder-width or slightly wider overhand grip.',
			'Pull the chest toward the handles, driving the elbows down to the sides.',
			'Lower slowly to straight arms. Drop the assistance as you get stronger.'
		].join('\n'),
		primaryMuscles: ['Lats'],
		secondaryMuscles: ['Biceps', 'Middle Back']
	}
];
