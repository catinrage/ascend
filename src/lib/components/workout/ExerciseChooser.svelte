<script lang="ts">
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import CircleDashedIcon from '@lucide/svelte/icons/circle-dashed';
	import CircleIcon from '@lucide/svelte/icons/circle';
	import CircleDotIcon from '@lucide/svelte/icons/circle-dot';
	import RepeatIcon from '@lucide/svelte/icons/repeat';
	import SkipForwardIcon from '@lucide/svelte/icons/skip-forward';
	import ExercisePicker from '$lib/components/ExercisePicker.svelte';
	import ListGroup from '$lib/components/list/ListGroup.svelte';
	import ListRow from '$lib/components/list/ListRow.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import type { SearchableExercise } from '$lib/domain/exercise-search';
	import { targetLabel } from '$lib/domain/set-label';

	type ChooserExercise = {
		id: string;
		name: string;
		planned?: boolean;
		isSkipped: number;
		continuedBy?: string | null;
		originalName: string | null;
		target: {
			setCount: number;
			minReps: number | null;
			maxReps: number | null;
			durationSeconds?: number | null;
		} | null;
		sets: unknown[];
	};

	let {
		exercises,
		pendingCounts,
		library,
		disabled = false,
		onAdd
	}: {
		exercises: ChooserExercise[];
		/** Sets saved on this device but not yet synced, per workout exercise. */
		pendingCounts: Record<string, number>;
		library: SearchableExercise[];
		disabled?: boolean;
		onAdd: (exerciseId: string) => void;
	} = $props();

	type Status = 'todo' | 'started' | 'done' | 'skipped' | 'switched';

	const doneCount = (exercise: ChooserExercise) =>
		exercise.sets.length + (pendingCounts[exercise.id] ?? 0);

	function status(exercise: ChooserExercise): Status {
		if (exercise.isSkipped === 1) return 'skipped';
		if (exercise.continuedBy) return 'switched';
		const done = doneCount(exercise);
		if (exercise.target && done >= exercise.target.setCount) return 'done';
		return done > 0 ? 'started' : 'todo';
	}

	const planned = $derived(exercises.filter((exercise) => exercise.planned !== false));
	const extra = $derived(exercises.filter((exercise) => exercise.planned === false));
	// The first planned exercise not finished yet is suggested next.
	const upNextId = $derived(
		planned.find((exercise) => ['todo', 'started'].includes(status(exercise)))?.id ?? null
	);
	// An exercise switched away from mid-way and its replacement count as one.
	const plannedCount = $derived(planned.filter((exercise) => !exercise.continuedBy).length);
	const remaining = $derived(
		planned.filter((exercise) => ['todo', 'started'].includes(status(exercise))).length
	);

	const ICONS = {
		todo: CircleIcon,
		started: CircleDotIcon,
		done: CircleCheckIcon,
		skipped: SkipForwardIcon,
		switched: RepeatIcon
	};

	function describe(exercise: ChooserExercise) {
		const done = doneCount(exercise);
		const target = exercise.target
			? targetLabel({
					...exercise.target,
					durationSeconds: exercise.target.durationSeconds ?? null
				})
			: null;
		switch (status(exercise)) {
			case 'skipped':
				return 'Skipped';
			case 'switched':
				return `Switched to ${exercise.continuedBy} after ${done} ${done === 1 ? 'set' : 'sets'}`;
			case 'done':
				return `Done · ${done} ${done === 1 ? 'set' : 'sets'}`;
			case 'started':
				return exercise.target
					? `${done} of ${exercise.target.setCount} sets`
					: `${done} ${done === 1 ? 'set' : 'sets'}`;
			default:
				return exercise.originalName
					? `Instead of ${exercise.originalName}${target ? ` · ${target}` : ''}`
					: (target ?? 'Not started');
		}
	}

	let picked = $state('');
</script>

<ListGroup
	title="Choose an exercise"
	description={remaining
		? `${remaining} of ${plannedCount} planned ${remaining === 1 ? 'exercise' : 'exercises'} left`
		: plannedCount
			? 'Every planned exercise is done.'
			: 'This day has no planned exercises.'}
>
	{#each planned as exercise (exercise.id)}
		<ListRow
			href={`?exercise=${exercise.id}`}
			icon={exercise.id === upNextId ? CircleDashedIcon : ICONS[status(exercise)]}
			tone={exercise.id === upNextId || status(exercise) === 'done' ? 'primary' : 'default'}
			label={exercise.name}
			description={describe(exercise)}
		>
			{#snippet control()}
				{#if exercise.id === upNextId}<Badge>Up next</Badge>{/if}
			{/snippet}
		</ListRow>
	{/each}
</ListGroup>

{#if extra.length}
	<ListGroup title="Added today" description="Not part of the plan">
		{#each extra as exercise (exercise.id)}
			<ListRow
				href={`?exercise=${exercise.id}`}
				icon={ICONS[status(exercise)]}
				label={exercise.name}
				description={describe(exercise)}
			/>
		{/each}
	</ListGroup>
{/if}

<ExercisePicker
	id="add-unplanned-exercise"
	exercises={library}
	bind:value={picked}
	{disabled}
	placeholder="+ Add an exercise that is not in the plan"
	onSelect={(exerciseId) => {
		picked = '';
		onAdd(exerciseId);
	}}
/>
