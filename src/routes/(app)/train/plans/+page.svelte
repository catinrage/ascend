<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CalendarCheckIcon from '@lucide/svelte/icons/calendar-check';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { Spinner } from '$lib/components/ui/spinner';
	import { getExercises } from '$lib/features/library/library.remote';
	import {
		addPlanDay,
		addExerciseToPlan,
		createPlan,
		getActivePlanBuilderData,
		getPlans
	} from '$lib/features/training/training.remote';

	const plans = $derived(await getPlans());
	const builder = $derived(await getActivePlanBuilderData());
	const exercises = $derived(await getExercises());
	let name = $state('');
	let dayName = $state('Day 1');
	let saving = $state(false);
	let message = $state('');
	let selectedExerciseId = $state('');
	let setCount = $state('3');
	let restSeconds = $state('90');
	let minReps = $state('8');
	let maxReps = $state('12');
	let targetRir = $state('2');
	let exerciseNotes = $state('');
	let exerciseSaving = $state(false);
	let exerciseMessage = $state('');
	let selectedPlanDayId = $state('');
	let newDayName = $state('');
	let daySaving = $state(false);
	let dayMessage = $state('');

	$effect(() => {
		if (builder && !builder.days.some((day) => day.id === selectedPlanDayId)) {
			selectedPlanDayId = builder.days[0]?.id ?? '';
		}
	});

	async function save() {
		message = '';
		if (!name.trim() || !dayName.trim()) {
			message = 'Enter a plan and first workout name.';
			return;
		}
		saving = true;
		try {
			await createPlan({ name, dayName });
			name = '';
			message = 'Plan is active and ready for its exercises.';
			await invalidateAll();
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not create plan.';
		} finally {
			saving = false;
		}
	}

	async function addExercise() {
		exerciseMessage = '';
		const selectedDay = builder?.days.find((day) => day.id === selectedPlanDayId);
		const count = Number(setCount);
		const rest = Number(restSeconds);
		const minimum = Number(minReps);
		const maximum = Number(maxReps);
		const rir = targetRir === '' ? null : Number(targetRir);
		if (
			!selectedDay ||
			!selectedExerciseId ||
			!Number.isInteger(count) ||
			count < 1 ||
			!Number.isInteger(rest) ||
			rest < 0 ||
			!Number.isInteger(minimum) ||
			minimum < 1 ||
			!Number.isInteger(maximum) ||
			maximum < minimum ||
			(rir !== null && (!Number.isInteger(rir) || rir < 0 || rir > 10))
		) {
			exerciseMessage = 'Check the exercise, set target, rep range, rest, and RIR.';
			return;
		}
		exerciseSaving = true;
		try {
			await addExerciseToPlan({
				planDayId: selectedDay.id,
				exerciseId: selectedExerciseId,
				setCount: count,
				restSeconds: rest,
				minReps: minimum,
				maxReps: maximum,
				targetRir: rir,
				notes: exerciseNotes.trim() || null
			});
			selectedExerciseId = '';
			exerciseNotes = '';
			await invalidateAll();
		} catch (error) {
			exerciseMessage = error instanceof Error ? error.message : 'Could not add exercise.';
		} finally {
			exerciseSaving = false;
		}
	}

	async function addDay() {
		dayMessage = '';
		if (!newDayName.trim()) {
			dayMessage = 'Name the training day first.';
			return;
		}
		daySaving = true;
		try {
			const day = await addPlanDay({ name: newDayName });
			newDayName = '';
			selectedPlanDayId = day.id;
			await invalidateAll();
		} catch (error) {
			dayMessage = error instanceof Error ? error.message : 'Could not add training day.';
		} finally {
			daySaving = false;
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">TRAINING</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Plans</h1>
			<p class="text-muted-foreground text-sm">
				Start with your coach's program, then make it yours set by set.
			</p>
		</header>

		<Card.Root>
			<Card.Header>
				<Card.Title>Create an active plan</Card.Title>
				<Card.Description
					>Your current active plan is archived when this one begins.</Card.Description
				>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="plan-name">Plan name</Field.FieldLabel>
						<Input id="plan-name" bind:value={name} placeholder="e.g. Autumn strength block" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="plan-day">First workout</Field.FieldLabel>
						<Input id="plan-day" bind:value={dayName} placeholder="e.g. Upper A" />
					</Field.Field>
					<Field.Field>
						<Button class="w-full" disabled={saving} onclick={save}>
							{#if saving}<Spinner data-icon="inline-start" />{/if}
							{saving ? 'Creating…' : 'Create active plan'}
							<ArrowRightIcon data-icon="inline-end" />
						</Button>
					</Field.Field>
				</Field.FieldGroup>
				{#if message}<p class="text-muted-foreground mt-3 text-sm">{message}</p>{/if}
			</Card.Content>
		</Card.Root>

		{#if builder}
			<Card.Root>
				<Card.Header>
					<div class="flex items-center justify-between gap-3">
						<Card.Title>{builder.plan.name}</Card.Title>
						<Badge>Active plan</Badge>
					</div>
					<Card.Description>Add workout days and their movements.</Card.Description>
				</Card.Header>
				<Card.Content>
					<Field.FieldGroup>
						<Field.Field>
							<Field.FieldLabel for="new-plan-day">New training day</Field.FieldLabel>
							<div class="flex gap-2">
								<Input id="new-plan-day" bind:value={newDayName} placeholder="e.g. Lower B" />
								<Button disabled={daySaving} onclick={addDay}>
									{#if daySaving}<Spinner data-icon="inline-start" />{/if}<PlusIcon
										data-icon="inline-start"
									/>Add day
								</Button>
							</div>
						</Field.Field>
						{#if dayMessage}<p class="text-destructive text-sm">{dayMessage}</p>{/if}
						<Field.Field>
							<Field.FieldLabel for="plan-day-select">Training day</Field.FieldLabel>
							<NativeSelect.Root id="plan-day-select" bind:value={selectedPlanDayId} class="w-full">
								{#each builder.days as day}<NativeSelect.Option value={day.id}
										>{day.name}</NativeSelect.Option
									>{/each}
							</NativeSelect.Root>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="plan-exercise">Exercise</Field.FieldLabel>
							<NativeSelect.Root id="plan-exercise" bind:value={selectedExerciseId} class="w-full">
								<NativeSelect.Option value="">Choose an exercise</NativeSelect.Option>
								{#each exercises as exercise}<NativeSelect.Option value={exercise.id}
										>{exercise.name}</NativeSelect.Option
									>{/each}
							</NativeSelect.Root>
						</Field.Field>
						<Field.FieldGroup class="grid grid-cols-2 gap-3">
							<Field.Field>
								<Field.FieldLabel for="plan-set-count">Working sets</Field.FieldLabel>
								<Input id="plan-set-count" bind:value={setCount} min="1" max="12" type="number" />
							</Field.Field>
							<Field.Field>
								<Field.FieldLabel for="plan-rest">Rest seconds</Field.FieldLabel>
								<Input id="plan-rest" bind:value={restSeconds} min="0" max="3600" type="number" />
							</Field.Field>
						</Field.FieldGroup>
						<Field.FieldGroup class="grid grid-cols-3 gap-3">
							<Field.Field>
								<Field.FieldLabel for="plan-min-reps">Min reps</Field.FieldLabel>
								<Input id="plan-min-reps" bind:value={minReps} min="1" type="number" />
							</Field.Field>
							<Field.Field>
								<Field.FieldLabel for="plan-max-reps">Max reps</Field.FieldLabel>
								<Input id="plan-max-reps" bind:value={maxReps} min="1" type="number" />
							</Field.Field>
							<Field.Field>
								<Field.FieldLabel for="plan-rir">Target RIR</Field.FieldLabel>
								<Input id="plan-rir" bind:value={targetRir} min="0" max="10" type="number" />
							</Field.Field>
						</Field.FieldGroup>
						<Field.Field>
							<Field.FieldLabel for="plan-exercise-notes">Coach cue</Field.FieldLabel>
							<Input
								id="plan-exercise-notes"
								bind:value={exerciseNotes}
								maxlength={1000}
								placeholder="Tempo, setup, technique…"
							/>
						</Field.Field>
						<Field.Field
							><Button
								class="w-full"
								disabled={exerciseSaving || exercises.length === 0}
								onclick={addExercise}
								>{#if exerciseSaving}<Spinner data-icon="inline-start" />{/if}{exerciseSaving
									? 'Adding…'
									: 'Add to workout'}</Button
							></Field.Field
						>
					</Field.FieldGroup>
					{#if exercises.length === 0}<p class="text-muted-foreground mt-3 text-sm">
							Create exercises first in More → Exercises.
						</p>{/if}
					{#if exerciseMessage}<p class="text-destructive mt-3 text-sm">{exerciseMessage}</p>{/if}
				</Card.Content>
				<Card.Footer class="flex-col items-stretch gap-2">
					{#each builder.days as day}
						<div class="border-border flex flex-col gap-2 rounded-md border p-3">
							<div class="flex items-center justify-between gap-3">
								<span class="font-medium">{day.name}</span>
								<Badge variant="secondary">{day.exercises.length} movements</Badge>
							</div>
							{#each day.exercises as exercise}<div
									class="text-muted-foreground flex items-center justify-between gap-4 text-sm"
								>
									<div class="flex min-w-0 flex-col">
										<span class="text-foreground font-medium">{exercise.name}</span>
										{#if exercise.notes}<span class="truncate text-xs">{exercise.notes}</span>{/if}
									</div>
									<span class="shrink-0 text-right"
										>{exercise.setCount} × {exercise.sets[0]?.minReps ?? '—'}–{exercise.sets[0]
											?.maxReps ?? '—'}<br />{exercise.restSeconds ?? 90}s · RIR {exercise.targetRir ??
											'—'}</span
									>
								</div>{:else}<p class="text-muted-foreground text-sm">
									No movements added yet.
								</p>{/each}
						</div>
					{/each}
				</Card.Footer>
			</Card.Root>
		{/if}

		{#if plans.length}
			<Card.Root>
				<Card.Header><Card.Title>Your plans</Card.Title></Card.Header>
				<Card.Content class="p-0">
					<ul class="divide-border divide-y">
						{#each plans as plan}
							<li class="flex items-center justify-between gap-3 px-6 py-4">
								<div class="flex flex-col gap-1">
									<span class="font-medium">{plan.name}</span><span
										class="text-muted-foreground text-xs">{plan.scheduleMode} schedule</span
									>
								</div>
								<Badge variant={plan.status === 'active' ? 'default' : 'secondary'}
									>{plan.status}</Badge
								>
							</li>
						{/each}
					</ul>
				</Card.Content>
			</Card.Root>
		{:else}
			<Empty.Root class="border-border border">
				<Empty.Header
					><Empty.Media variant="icon"><CalendarCheckIcon /></Empty.Media><Empty.Title
						>No plans yet</Empty.Title
					><Empty.Description>Create your first plan to put a workout on Today.</Empty.Description
					></Empty.Header
				>
			</Empty.Root>
		{/if}
	</main>

	{#snippet pending()}<div class="text-muted-foreground p-4 text-sm">Loading plans…</div>{/snippet}
</svelte:boundary>
