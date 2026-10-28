import { isAssisted } from './assisted';
import { satisfactionLabel } from './satisfaction';
import { setLabel } from './set-label';
import type { SetSides } from './sides';

type SummarySet = {
	type: string;
	displayWeightG: number | null;
	reps: number | null;
	durationSeconds: number | null;
	bouts?: number[] | null;
	rir: number | null;
	sides?: SetSides | null;
};

type SummaryExercise = {
	name: string;
	isSkipped: number;
	/** Assisted exercises log the weight that helps. Missing means a normal load. */
	loadType?: string;
	sets: SummarySet[];
};

export function buildWorkoutShareText(input: {
	name: string;
	planName: string | null;
	startedAt: number;
	durationMinutes: number | null;
	setCount: number;
	volumeG: number;
	satisfaction?: number | null;
	reflection?: string | null;
	exercises: SummaryExercise[];
}) {
	const lines = [
		input.name,
		`${new Date(input.startedAt).toLocaleDateString()}${input.planName ? ` · ${input.planName}` : ''}`,
		[
			input.durationMinutes ? `${input.durationMinutes} min` : null,
			`${input.setCount} sets`,
			input.volumeG > 0 ? `${(input.volumeG / 1000).toFixed(0)} kg volume` : null
		]
			.filter(Boolean)
			.join(' · '),
		...(satisfactionLabel(input.satisfaction ?? null)
			? [`Felt: ${satisfactionLabel(input.satisfaction ?? null)}`]
			: []),
		...(input.reflection ? [input.reflection] : []),
		''
	];

	for (const exercise of input.exercises) {
		if (exercise.isSkipped === 1) {
			lines.push(`${exercise.name} — skipped`);
			continue;
		}
		lines.push(exercise.name);
		const assisted = isAssisted(exercise.loadType);
		for (const set of exercise.sets) {
			const type = set.type === 'working' ? '' : `${capitalize(set.type)} · `;
			// Loaded rep sets read `80.0 kg × 10`; say what the 10 counts.
			const loadedReps = set.durationSeconds === null && Boolean(set.displayWeightG);
			const label = setLabel({ ...set, assisted });
			const amount = loadedReps ? `${label} reps` : label;
			lines.push(`  ${type}${amount}${set.rir === null ? '' : ` · ${set.rir} RIR`}`);
		}
		lines.push('');
	}

	lines.push('Tracked with Ascend');
	return lines.join('\n').trim();
}

function capitalize(value: string) {
	return value.charAt(0).toUpperCase() + value.slice(1);
}
