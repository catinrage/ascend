<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { formatDuration, parseDuration } from '$lib/domain/duration';
	import { parseDecimal } from '$lib/domain/numbers';
	import { invalidateAll } from '$app/navigation';
	import CheckIcon from '@lucide/svelte/icons/check';
	import TargetIcon from '@lucide/svelte/icons/target';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import ExercisePicker from '$lib/components/ExercisePicker.svelte';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { getExerciseSummaries } from '$lib/features/library/library.remote';
	import { addGoal, getGoals, markGoalComplete } from '$lib/features/goals/goals.remote';

	type GoalType = 'bodyweight' | 'strength' | 'reps' | 'consistency';
	// One await for all of the page's queries: they load in parallel and resolve together.
	const [goals, exercises] = $derived(await Promise.all([getGoals(), getExerciseSummaries()]));
	const activeGoals = $derived(goals.filter((goal) => goal.status === 'active'));
	const completedGoals = $derived(goals.filter((goal) => goal.status === 'completed'));
	let type = $state<GoalType>('bodyweight');
	let name = $state('');
	let target = $state('');
	let exerciseId = $state('');
	let saving = $state(false);
	let completingId = $state<string | null>(null);
	let message = $state('');
	// Timed exercises (holds, stretches, cardio) aim for a time rather than a rep count.
	const timed = $derived(
		type === 'reps' &&
			exercises.find((exercise) => exercise.id === exerciseId)?.measure === 'duration'
	);
	const targetLabel = $derived(
		type === 'bodyweight' || type === 'strength'
			? 'Target kg'
			: timed
				? 'Target time'
				: type === 'reps'
					? 'Target reps'
					: 'Workouts per week'
	);

	async function save() {
		message = '';
		const targetNumber = timed
			? (parseDuration(target) ?? Number.NaN)
			: (parseDecimal(target) ?? Number.NaN);
		const isWeight = type === 'bodyweight' || type === 'strength';
		const targetValue = isWeight ? Math.round(targetNumber * 1000) : Math.round(targetNumber);
		if (!name.trim() || !Number.isFinite(targetNumber) || targetNumber <= 0) {
			message = timed
				? 'Enter a goal name and a target time, like 45, 1:30 or 2 min.'
				: 'Enter a goal name and valid target.';
			return;
		}
		if ((type === 'strength' || type === 'reps') && !exerciseId) {
			message = 'Choose the exercise this goal belongs to.';
			return;
		}
		saving = true;
		try {
			await addGoal({
				type,
				name,
				exerciseId: type === 'strength' || type === 'reps' ? exerciseId : null,
				targetValue,
				unit: isWeight ? 'kg' : timed ? 's' : type === 'reps' ? 'reps' : 'workouts/week'
			});
			name = '';
			target = '';
			exerciseId = '';
			await invalidateAll();
		} catch (error) {
			message = errorMessage(error, 'Could not save goal.');
		} finally {
			saving = false;
		}
	}

	async function complete(id: string) {
		completingId = id;
		try {
			await markGoalComplete({ id });
			await invalidateAll();
		} finally {
			completingId = null;
		}
	}

	function displayTarget(goal: (typeof goals)[number]) {
		if (goal.unit === 'kg') return `${(goal.targetValue / 1000).toFixed(1)} kg`;
		if (goal.unit === 's') return formatDuration(goal.targetValue);
		return `${goal.targetValue} ${goal.unit}`;
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">GOALS</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Targets</h1>
			<p class="text-muted-foreground text-sm">Keep the next meaningful milestone visible.</p>
		</header>

		<Card.Root>
			<Card.Header>
				<div class="flex items-center gap-2"><TargetIcon /><Card.Title>New goal</Card.Title></div>
				<Card.Description
					>Body, strength, reps or time on an exercise, or weekly consistency.</Card.Description
				>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="goal-type">Goal type</Field.FieldLabel>
						<AppSelect
							id="goal-type"
							bind:value={type}
							options={[
								{ value: 'bodyweight', label: 'Bodyweight' },
								{ value: 'strength', label: 'Strength' },
								{ value: 'reps', label: 'Rep or time target' },
								{ value: 'consistency', label: 'Consistency' }
							]}
						/>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="goal-name">Name</Field.FieldLabel>
						<Input id="goal-name" bind:value={name} placeholder="e.g. 100 kg bench press" />
					</Field.Field>
					{#if type === 'strength' || type === 'reps'}
						<Field.Field>
							<Field.FieldLabel for="goal-exercise">Exercise</Field.FieldLabel>
							<ExercisePicker id="goal-exercise" {exercises} bind:value={exerciseId} />
						</Field.Field>
					{/if}
					<Field.Field>
						<Field.FieldLabel for="goal-target">{targetLabel}</Field.FieldLabel>
						{#if timed}
							<Input
								id="goal-target"
								bind:value={target}
								inputmode="tel"
								autocomplete="off"
								placeholder="45, 1:30 or 2 min"
							/>
						{:else}
							<Input
								id="goal-target"
								bind:value={target}
								inputmode="decimal"
								min="0"
								type="number"
							/>
						{/if}
					</Field.Field>
					<Field.Field>
						<Button class="w-full" disabled={saving} onclick={save}>
							{#if saving}<Spinner data-icon="inline-start" />{/if}Save goal
						</Button>
					</Field.Field>
				</Field.FieldGroup>
				{#if message}<p class="text-destructive mt-3 text-sm">{message}</p>{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header
				><Card.Title>Active goals</Card.Title><Card.Description
					>{activeGoals.length} in focus</Card.Description
				></Card.Header
			>
			<Card.Content class="flex flex-col gap-3">
				{#each activeGoals as goal}
					<div class="border-border flex items-center justify-between gap-3 rounded-md border p-3">
						<div class="flex min-w-0 flex-col gap-1">
							<span class="truncate font-medium">{goal.name}</span><span
								class="text-muted-foreground text-xs capitalize"
								>{goal.unit === 's' ? 'time' : goal.type} · {displayTarget(goal)}</span
							>
						</div>
						<Button
							size="icon-sm"
							variant="outline"
							disabled={completingId === goal.id}
							onclick={() => complete(goal.id)}
							aria-label={`Complete ${goal.name}`}
						>
							{#if completingId === goal.id}<Spinner />{:else}<CheckIcon />{/if}
						</Button>
					</div>
				{:else}
					<p class="text-muted-foreground text-sm">No active goals yet.</p>
				{/each}
			</Card.Content>
		</Card.Root>

		{#if completedGoals.length}
			<Card.Root>
				<Card.Header><Card.Title>Completed</Card.Title></Card.Header>
				<Card.Content class="flex flex-col gap-2">
					{#each completedGoals.slice(0, 10) as goal}
						<div class="flex items-center justify-between gap-3 text-sm">
							<span>{goal.name}</span><Badge variant="secondary">{displayTarget(goal)}</Badge>
						</div>
					{/each}
				</Card.Content>
			</Card.Root>
		{/if}
	</main>
	{#snippet pending()}<AppLoading label="Loading goals" />{/snippet}
</svelte:boundary>
