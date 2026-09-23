<script lang="ts">
	import ChevronsUpDownIcon from '@lucide/svelte/icons/chevrons-up-down';
	import CheckIcon from '@lucide/svelte/icons/check';
	import * as Command from '$lib/components/ui/command';
	import { Button } from '$lib/components/ui/button';
	import { equipmentLabel } from '$lib/domain/exercise-labels';
	import { searchExercises, type SearchableExercise } from '$lib/domain/exercise-search';

	const RESULT_LIMIT = 50;

	let {
		id,
		exercises,
		value = $bindable(''),
		placeholder = 'Choose an exercise',
		disabled = false,
		onSelect
	}: {
		id: string;
		exercises: SearchableExercise[];
		value?: string;
		placeholder?: string;
		disabled?: boolean;
		onSelect?: (id: string) => void;
	} = $props();

	let open = $state(false);
	let query = $state('');
	const selected = $derived(exercises.find((exercise) => exercise.id === value) ?? null);
	const results = $derived(searchExercises(exercises, query, {}, RESULT_LIMIT));

	function describe(exercise: SearchableExercise) {
		return [exercise.primaryMuscles?.join(', '), equipmentLabel(exercise.equipmentCategory)]
			.filter(Boolean)
			.join(' · ');
	}

	function choose(exerciseId: string) {
		value = exerciseId;
		open = false;
		query = '';
		onSelect?.(exerciseId);
	}
</script>

<Button
	{id}
	type="button"
	variant="outline"
	class="h-auto min-h-9 w-full justify-between py-2 text-left font-normal"
	{disabled}
	aria-haspopup="dialog"
	aria-expanded={open}
	onclick={() => (open = true)}
>
	<span class="flex min-w-0 flex-col">
		<span class="truncate">{selected?.name ?? placeholder}</span>
		{#if selected && describe(selected)}
			<span class="text-muted-foreground truncate text-xs">{describe(selected)}</span>
		{/if}
	</span>
	<ChevronsUpDownIcon data-icon="inline-end" class="text-muted-foreground" />
</Button>

<Command.Dialog
	bind:open
	shouldFilter={false}
	title="Choose an exercise"
	description="Search by name, muscle or equipment."
>
	<Command.Input bind:value={query} placeholder={`Search ${exercises.length} exercises…`} />
	<Command.List class="max-h-[60vh]">
		<Command.Empty>No exercise matches “{query}”.</Command.Empty>
		<Command.Group
			heading={results.total > results.items.length
				? `Top ${results.items.length} of ${results.total} · keep typing to narrow`
				: `${results.total} ${results.total === 1 ? 'exercise' : 'exercises'}`}
		>
			{#each results.items as exercise (exercise.id)}
				<Command.Item value={exercise.id} onSelect={() => choose(exercise.id)}>
					<span class="flex min-w-0 flex-1 flex-col">
						<span class="truncate">{exercise.name}</span>
						{#if describe(exercise)}
							<span class="text-muted-foreground truncate text-xs">{describe(exercise)}</span>
						{/if}
					</span>
					{#if exercise.id === value}<CheckIcon class="text-primary" />{/if}
				</Command.Item>
			{/each}
		</Command.Group>
	</Command.List>
</Command.Dialog>
