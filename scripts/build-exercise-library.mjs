// Builds src/lib/server/library/catalog/exercise-library.json from free-exercise-db
// (https://github.com/yuhonas/free-exercise-db, Unlicense / public domain).
// Usage: node scripts/build-exercise-library.mjs [path-to-exercises.json]
// Without a path the pinned upstream commit is downloaded.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const SOURCE_COMMIT = 'a859101d633a01c4a1a920d6a8ce41dabba0705f';
const SOURCE_URL = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${SOURCE_COMMIT}/dist/exercises.json`;
const OUTPUT = 'src/lib/server/library/catalog/exercise-library.json';
// Fixed namespace so every build produces the same exercise ids.
const NAMESPACE = 'b6a1f7de-2c1e-4a53-9a7f-5f1f3f0e7a21';

const source = process.argv[2]
	? JSON.parse(await readFile(process.argv[2], 'utf8'))
	: await (await fetch(SOURCE_URL)).json();

function uuidV5(name) {
	const namespace = Buffer.from(NAMESPACE.replaceAll('-', ''), 'hex');
	const hash = createHash('sha1').update(namespace).update(name).digest();
	hash[6] = (hash[6] & 0x0f) | 0x50;
	hash[8] = (hash[8] & 0x3f) | 0x80;
	const hex = hash.subarray(0, 16).toString('hex');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function titleCase(value) {
	return value.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

// Bar, ring and parallel-bar movements that the source files under "other" equipment.
const BODYWEIGHT_MOVEMENT =
	/pull[- ]?ups?|chin[- ]?ups?|\bchins?\b|\bdips?\b|muscle[- ]?ups?|push[- ]?ups?/i;

function equipmentCategory(exercise) {
	const category = sourceEquipmentCategory(exercise);
	const isBodyweightMovement =
		exercise.category !== 'stretching' && BODYWEIGHT_MOVEMENT.test(exercise.name);
	return isBodyweightMovement && category === 'other' ? 'bodyweight' : category;
}

function sourceEquipmentCategory(exercise) {
	const name = exercise.name.toLowerCase();
	if (name.includes('smith')) return 'smith';
	if (name.includes('trap bar')) return 'trap_bar';
	switch (exercise.equipment) {
		case 'barbell':
			return 'barbell';
		case 'e-z curl bar':
			return 'ez_bar';
		case 'dumbbell':
			return 'dumbbell';
		case 'cable':
			return 'cable';
		case 'machine':
			return /leg press|hack squat|sled/.test(name) ? 'plate_loaded_machine' : 'machine_stack';
		case 'kettlebells':
			return 'kettlebell';
		case 'bands':
			return 'band';
		case 'medicine ball':
			return 'medicine_ball';
		case 'exercise ball':
			return 'stability_ball';
		case 'foam roll':
			return 'foam_roller';
		case 'body only':
			return 'bodyweight';
		case null:
		case undefined:
			return ['stretching', 'plyometrics', 'cardio'].includes(exercise.category)
				? 'bodyweight'
				: 'other';
		default:
			return 'other';
	}
}

function loadType(category, name) {
	switch (category) {
		case 'barbell':
		case 'ez_bar':
		case 'trap_bar':
		case 'smith':
			return 'barbell';
		case 'dumbbell':
			return 'dumbbell_per_hand';
		case 'cable':
			return 'cable';
		case 'machine_stack':
			return 'machine_stack';
		case 'plate_loaded_machine':
			return 'plate_loaded_machine';
		case 'kettlebell':
		case 'medicine_ball':
			return 'fixed_weight';
		case 'bodyweight':
			if (/weighted/i.test(name)) return 'bodyweight_plus_weight';
			if (/assisted/i.test(name)) return 'bodyweight_assisted';
			return 'bodyweight';
		default:
			return 'other';
	}
}

function defaultRestSeconds(exercise) {
	if (exercise.category === 'stretching') return 30;
	if (exercise.category === 'cardio') return 60;
	if (exercise.category === 'plyometrics') return 90;
	if (['powerlifting', 'olympic weightlifting', 'strongman'].includes(exercise.category))
		return 180;
	if (exercise.mechanic === 'compound') return 120;
	return 90;
}

const exercises = source
	.map((exercise) => {
		const category = equipmentCategory(exercise);
		const primary = [...new Set(exercise.primaryMuscles.map(titleCase))];
		const secondary = [...new Set(exercise.secondaryMuscles.map(titleCase))].filter(
			(muscle) => !primary.includes(muscle)
		);
		return {
			id: uuidV5(`free-exercise-db:${exercise.id}`),
			libraryId: `fedb:${exercise.id}`,
			name: exercise.name.trim(),
			category: exercise.category.replaceAll(' ', '_'),
			equipmentCategory: category,
			loadType: loadType(category, exercise.name),
			level: exercise.level ?? null,
			mechanic: exercise.mechanic ?? null,
			force: exercise.force ?? null,
			defaultRestSeconds: defaultRestSeconds(exercise),
			instructions: exercise.instructions.join('\n'),
			primaryMuscles: primary,
			secondaryMuscles: secondary
		};
	})
	.sort((a, b) => a.name.localeCompare(b.name));

// One exercise per line keeps the file compact while diffs stay readable.
await writeFile(
	OUTPUT,
	`[\n${exercises.map((exercise) => JSON.stringify(exercise)).join(',\n')}\n]\n`
);
console.log(`Wrote ${exercises.length} exercises to ${OUTPUT}`);
