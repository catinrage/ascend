<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import CheckIcon from '@lucide/svelte/icons/check';
	import TargetIcon from '@lucide/svelte/icons/target';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { Spinner } from '$lib/components/ui/spinner';
	import { getExercises } from '$lib/features/library/library.remote';
	import { addGoal, getGoals, markGoalComplete } from '$lib/features/goals/goals.remote';

	type GoalType = 'bodyweight' | 'strength' | 'reps' | 'consistency';
	const goals = $derived(await getGoals());
	const exercises = $derived(await getExercises());
	const activeGoals = $derived(goals.filter((goal) => goal.status === 'active'));
	const completedGoals = $derived(goals.filter((goal) => goal.status === 'completed'));
	let type = $state<GoalType>('bodyweight');
	let name = $state('');
	let target = $state('');
	let exerciseId = $state('');
	let saving = $state(false);
	let completingId = $state<string | null>(null);
	let message = $state('');
	const targetLabel = $derived(
		type === 'bodyweight' || type === 'strength'
			? 'Target kg'
			: type === 'reps'
				? 'Target reps'
				: 'Workouts per week'
	);

	async function save() {
		message = '';
		const targetNumber = Number(target.replace(',', '.'));
		const isWeight = type === 'bodyweight' || type === 'strength';
		const targetValue = isWeight ? Math.round(targetNumber * 1000) : Math.round(targetNumber);
		if (!name.trim() || !Number.isFinite(targetNumber) || targetNumber <= 0) {
			message = 'Enter a goal name and valid target.';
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
				unit: isWeight ? 'kg' : type === 'reps' ? 'reps' : 'workouts/week'
			});
			name = '';
			target = '';
			exerciseId = '';
			await invalidateAll();
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not save goal.';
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
		return goal.unit === 'kg'
			? `${(goal.targetValue / 1000).toFixed(1)} kg`
			: `${goal.targetValue} ${goal.unit}`;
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
				<Card.Description>Body, strength, reps, or weekly consistency.</Card.Description>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="goal-type">Goal type</Field.FieldLabel>
						<NativeSelect.Root id="goal-type" bind:value={type}>
							<NativeSelect.Option value="bodyweight">Bodyweight</NativeSelect.Option>
							<NativeSelect.Option value="strength">Strength</NativeSelect.Option>
							<NativeSelect.Option value="reps">Rep target</NativeSelect.Option>
							<NativeSelect.Option value="consistency">Consistency</NativeSelect.Option>
						</NativeSelect.Root>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="goal-name">Name</Field.FieldLabel>
						<Input id="goal-name" bind:value={name} placeholder="e.g. 100 kg bench press" />
					</Field.Field>
					{#if type === 'strength' || type === 'reps'}
						<Field.Field>
							<Field.FieldLabel for="goal-exercise">Exercise</Field.FieldLabel>
							<NativeSelect.Root id="goal-exercise" bind:value={exerciseId}>
								<NativeSelect.Option value="">Choose an exercise</NativeSelect.Option>
								{#each exercises as exercise}<NativeSelect.Option value={exercise.id}
										>{exercise.name}</NativeSelect.Option
									>{/each}
							</NativeSelect.Root>
						</Field.Field>
					{/if}
					<Field.Field>
						<Field.FieldLabel for="goal-target">{targetLabel}</Field.FieldLabel>
						<Input id="goal-target" bind:value={target} inputmode="decimal" min="0" type="number" />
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
								>{goal.type} · {displayTarget(goal)}</span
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
	{#snippet pending()}<div class="text-muted-foreground p-4 text-sm">Loading goals…</div>{/snippet}
</svelte:boundary>
