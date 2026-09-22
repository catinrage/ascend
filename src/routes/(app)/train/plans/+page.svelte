<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import ArchiveIcon from '@lucide/svelte/icons/archive';
	import CalendarCheckIcon from '@lucide/svelte/icons/calendar-check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import ChevronUpIcon from '@lucide/svelte/icons/chevron-up';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import SaveIcon from '@lucide/svelte/icons/save';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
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
		activateTrainingPlan,
		addPlanDay,
		addExerciseToPlan,
		archiveTrainingPlan,
		createPlan,
		getActivePlanBuilderData,
		getPlans,
		moveDayInPlan,
		moveExerciseInPlan,
		removeDayFromPlan,
		removeExerciseFromPlan,
		saveActivePlan,
		savePlanDay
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
	let activePlanName = $state('');
	let activePlanDescription = $state('');
	let activePlanCoachNotes = $state('');
	let initializedPlanId = $state('');
	let planSaving = $state(false);
	let planMessage = $state('');
	let planActionId = $state('');
	let initializedDayId = $state('');
	let selectedDayName = $state('');
	let selectedDayTitle = $state('');
	let selectedDayNotes = $state('');
	let dayEditSaving = $state(false);

	$effect(() => {
		if (builder && !builder.days.some((day) => day.id === selectedPlanDayId)) {
			selectedPlanDayId = builder.days[0]?.id ?? '';
		}
		if (builder && initializedPlanId !== builder.plan.id) {
			initializedPlanId = builder.plan.id;
			activePlanName = builder.plan.name;
			activePlanDescription = builder.plan.description ?? '';
			activePlanCoachNotes = builder.plan.coachNotes ?? '';
		}
		const selectedDay = builder?.days.find((day) => day.id === selectedPlanDayId);
		if (selectedDay && initializedDayId !== selectedDay.id) {
			initializedDayId = selectedDay.id;
			selectedDayName = selectedDay.name;
			selectedDayTitle = selectedDay.title ?? '';
			selectedDayNotes = selectedDay.notes ?? '';
		}
	});

	async function savePlanDetails() {
		if (!activePlanName.trim()) {
			planMessage = 'Name the plan first.';
			return;
		}
		planSaving = true;
		planMessage = '';
		try {
			await saveActivePlan({
				name: activePlanName,
				description: activePlanDescription.trim() || null,
				coachNotes: activePlanCoachNotes.trim() || null
			});
			planMessage = 'Plan details saved.';
			await invalidateAll();
		} catch (error) {
			planMessage = error instanceof Error ? error.message : 'Could not save plan.';
		} finally {
			planSaving = false;
		}
	}

	async function archiveActivePlan() {
		if (!builder) return;
		planActionId = builder.plan.id;
		try {
			await archiveTrainingPlan({ id: builder.plan.id });
			initializedPlanId = '';
			await invalidateAll();
		} finally {
			planActionId = '';
		}
	}

	async function activatePlan(id: string) {
		planActionId = id;
		try {
			await activateTrainingPlan({ id });
			initializedPlanId = '';
			await invalidateAll();
		} finally {
			planActionId = '';
		}
	}

	async function moveExercise(id: string, direction: 'up' | 'down') {
		planActionId = id;
		try {
			await moveExerciseInPlan({ id, direction });
			await invalidateAll();
		} finally {
			planActionId = '';
		}
	}

	async function removeExercise(id: string) {
		planActionId = id;
		try {
			await removeExerciseFromPlan({ id });
			await invalidateAll();
		} finally {
			planActionId = '';
		}
	}

	async function saveDayDetails() {
		if (!selectedPlanDayId || !selectedDayName.trim()) return;
		dayEditSaving = true;
		dayMessage = '';
		try {
			await savePlanDay({
				id: selectedPlanDayId,
				name: selectedDayName,
				title: selectedDayTitle.trim() || null,
				notes: selectedDayNotes.trim() || null
			});
			dayMessage = 'Training day updated.';
			await invalidateAll();
		} catch (error) {
			dayMessage = error instanceof Error ? error.message : 'Could not update training day.';
		} finally {
			dayEditSaving = false;
		}
	}

	async function moveDay(id: string, direction: 'up' | 'down') {
		planActionId = id;
		try {
			await moveDayInPlan({ id, direction });
			await invalidateAll();
		} finally {
			planActionId = '';
		}
	}

	async function removeDay(id: string) {
		planActionId = id;
		dayMessage = '';
		try {
			await removeDayFromPlan({ id });
			initializedDayId = '';
			selectedPlanDayId = '';
			await invalidateAll();
		} catch (error) {
			dayMessage = error instanceof Error ? error.message : 'Could not remove training day.';
		} finally {
			planActionId = '';
		}
	}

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
						<div>
							<Card.Title>{builder.plan.name}</Card.Title>
							<Card.Description>Build the exact program your coach prescribed.</Card.Description>
						</div>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Archive active plan"
							disabled={planActionId === builder.plan.id}
							onclick={archiveActivePlan}><ArchiveIcon /></Button
						>
					</div>
				</Card.Header>
				<Card.Content>
					<Field.FieldGroup>
						<Field.Field>
							<Field.FieldLabel for="active-plan-name">Plan name</Field.FieldLabel>
							<Input id="active-plan-name" bind:value={activePlanName} maxlength={120} />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="active-plan-description">Description</Field.FieldLabel>
							<Input
								id="active-plan-description"
								bind:value={activePlanDescription}
								maxlength={1000}
								placeholder="Block focus and intent"
							/>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="active-plan-coach-notes">Coach notes</Field.FieldLabel>
							<Input
								id="active-plan-coach-notes"
								bind:value={activePlanCoachNotes}
								maxlength={3000}
								placeholder="Progression rules, deload guidance…"
							/>
						</Field.Field>
						<Button variant="outline" disabled={planSaving} onclick={savePlanDetails}>
							{#if planSaving}<Spinner data-icon="inline-start" />{:else}<SaveIcon
									data-icon="inline-start"
								/>{/if}
							Save plan details
						</Button>
						{#if planMessage}<p class="text-muted-foreground text-sm">{planMessage}</p>{/if}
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
						<Field.FieldGroup class="grid grid-cols-2 gap-3">
							<Field.Field>
								<Field.FieldLabel for="selected-day-name">Day label</Field.FieldLabel>
								<Input id="selected-day-name" bind:value={selectedDayName} maxlength={120} />
							</Field.Field>
							<Field.Field>
								<Field.FieldLabel for="selected-day-title">Workout title</Field.FieldLabel>
								<Input
									id="selected-day-title"
									bind:value={selectedDayTitle}
									maxlength={160}
									placeholder="Back + Biceps"
								/>
							</Field.Field>
						</Field.FieldGroup>
						<Field.Field>
							<Field.FieldLabel for="selected-day-notes">Day notes</Field.FieldLabel>
							<Input
								id="selected-day-notes"
								bind:value={selectedDayNotes}
								maxlength={2000}
								placeholder="Session-specific coach guidance"
							/>
						</Field.Field>
						<Button variant="outline" disabled={dayEditSaving} onclick={saveDayDetails}>
							{#if dayEditSaving}<Spinner data-icon="inline-start" />{:else}<SaveIcon
									data-icon="inline-start"
								/>{/if}Save day details
						</Button>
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
								<div class="min-w-0">
									<p class="font-medium">{day.name}</p>
									{#if day.title}<p class="text-muted-foreground truncate text-xs">
											{day.title}
										</p>{/if}
								</div>
								<div class="flex items-center gap-1">
									<Badge variant="secondary">{day.exercises.length}</Badge>
									<Button
										variant="ghost"
										size="icon-xs"
										disabled={day.position === 0 || planActionId === day.id}
										aria-label={`Move ${day.name} up`}
										onclick={() => moveDay(day.id, 'up')}><ChevronUpIcon /></Button
									>
									<Button
										variant="ghost"
										size="icon-xs"
										disabled={day.position === builder.days.length - 1 || planActionId === day.id}
										aria-label={`Move ${day.name} down`}
										onclick={() => moveDay(day.id, 'down')}><ChevronDownIcon /></Button
									>
									<Button
										variant="ghost"
										size="icon-xs"
										class="text-destructive"
										disabled={builder.days.length <= 1 || planActionId === day.id}
										aria-label={`Remove ${day.name}`}
										onclick={() => removeDay(day.id)}><TrashIcon /></Button
									>
								</div>
							</div>
							{#each day.exercises as exercise, exerciseIndex}<div
									class="text-muted-foreground flex items-center justify-between gap-4 text-sm"
								>
									<div class="flex min-w-0 flex-col">
										<span class="text-foreground font-medium">{exercise.name}</span>
										{#if exercise.notes}<span class="truncate text-xs">{exercise.notes}</span>{/if}
									</div>
									<div class="flex shrink-0 items-center gap-1">
										<span class="mr-1 text-right"
											>{exercise.setCount} × {exercise.sets[0]?.minReps ?? '—'}–{exercise.sets[0]
												?.maxReps ?? '—'}<br />{exercise.restSeconds ?? 90}s · RIR {exercise.targetRir ??
												'—'}</span
										>
										<Button
											variant="ghost"
											size="icon-xs"
											disabled={exerciseIndex === 0 || planActionId === exercise.id}
											aria-label={`Move ${exercise.name} up`}
											onclick={() => moveExercise(exercise.id, 'up')}><ChevronUpIcon /></Button
										>
										<Button
											variant="ghost"
											size="icon-xs"
											disabled={exerciseIndex === day.exercises.length - 1 ||
												planActionId === exercise.id}
											aria-label={`Move ${exercise.name} down`}
											onclick={() => moveExercise(exercise.id, 'down')}><ChevronDownIcon /></Button
										>
										<Button
											variant="ghost"
											size="icon-xs"
											class="text-destructive"
											disabled={planActionId === exercise.id}
											aria-label={`Remove ${exercise.name}`}
											onclick={() => removeExercise(exercise.id)}><TrashIcon /></Button
										>
									</div>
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
								{#if plan.status === 'active'}
									<Badge>active</Badge>
								{:else}
									<Button
										variant="outline"
										size="sm"
										disabled={planActionId === plan.id}
										onclick={() => activatePlan(plan.id)}
										>{#if planActionId === plan.id}<Spinner
												data-icon="inline-start"
											/>{/if}Activate</Button
									>
								{/if}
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
