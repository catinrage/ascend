<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import ActivityIcon from '@lucide/svelte/icons/activity';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { Spinner } from '$lib/components/ui/spinner';
	import {
		addExercise,
		addMuscle,
		getExerciseMuscles,
		getExercises,
		getMuscles,
		setExerciseMuscle
	} from '$lib/features/library/library.remote';

	const exercises = $derived(await getExercises());
	const muscles = $derived(await getMuscles());
	const exerciseMuscles = $derived(await getExerciseMuscles());
	const loadTypes = [
		['barbell', 'Barbell'],
		['dumbbell_per_hand', 'Dumbbell per hand'],
		['machine_stack', 'Machine stack'],
		['plate_loaded_machine', 'Plate-loaded machine'],
		['bodyweight', 'Bodyweight'],
		['bodyweight_plus_weight', 'Bodyweight + weight'],
		['bodyweight_assisted', 'Assisted bodyweight'],
		['cable', 'Cable'],
		['fixed_weight', 'Fixed weight'],
		['other', 'Other']
	] as const;

	type LoadType = (typeof loadTypes)[number][0];
	let name = $state('');
	let loadType = $state<LoadType>('machine_stack');
	let restSeconds = $state('90');
	let notes = $state('');
	let saving = $state(false);
	let message = $state('');
	let muscleName = $state('');
	let selectedExerciseId = $state('');
	let selectedMuscleId = $state('');
	let muscleRole = $state<'primary' | 'secondary' | 'stabilizer'>('primary');
	let muscleContribution = $state('1');
	let muscleSaving = $state(false);
	let muscleMessage = $state('');

	async function save() {
		message = '';
		const defaultRestSeconds = Number(restSeconds);
		if (!name.trim() || !Number.isInteger(defaultRestSeconds) || defaultRestSeconds < 0) {
			message = 'Enter an exercise name and a valid rest time.';
			return;
		}

		saving = true;
		try {
			await addExercise({
				name,
				loadType,
				defaultRestSeconds,
				notes: notes.trim() || undefined
			});
			name = '';
			notes = '';
			message = 'Exercise added.';
			await invalidateAll();
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not add exercise.';
		} finally {
			saving = false;
		}
	}

	async function saveMuscle() {
		if (!muscleName.trim()) {
			muscleMessage = 'Name the muscle first.';
			return;
		}
		muscleSaving = true;
		try {
			const muscle = await addMuscle({ name: muscleName });
			muscleName = '';
			selectedMuscleId = muscle.id;
			muscleMessage = 'Muscle saved.';
			await invalidateAll();
		} catch (error) {
			muscleMessage = error instanceof Error ? error.message : 'Could not save muscle.';
		} finally {
			muscleSaving = false;
		}
	}

	async function assignMuscle() {
		const contribution = Number(muscleContribution);
		if (
			!selectedExerciseId ||
			!selectedMuscleId ||
			!Number.isFinite(contribution) ||
			contribution < 0 ||
			contribution > 1
		) {
			muscleMessage = 'Choose an exercise, muscle, role, and contribution from 0 to 1.';
			return;
		}
		muscleSaving = true;
		try {
			await setExerciseMuscle({
				exerciseId: selectedExerciseId,
				muscleId: selectedMuscleId,
				role: muscleRole,
				contribution
			});
			muscleMessage = 'Exercise anatomy updated.';
			await invalidateAll();
		} catch (error) {
			muscleMessage = error instanceof Error ? error.message : 'Could not assign muscle.';
		} finally {
			muscleSaving = false;
		}
	}
</script>

<svelte:boundary>
	<div class="flex flex-col gap-4 p-4">
		<header class="flex flex-col gap-1">
			<h1 class="text-xl font-semibold">Exercises</h1>
			<p class="text-muted-foreground text-sm">
				Build the movements available to your training plans.
			</p>
		</header>

		<Card.Root>
			<Card.Header>
				<Card.Title>Add exercise</Card.Title>
				<Card.Description>Choose how the load should be tracked during a workout.</Card.Description>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="exercise-name">Name</Field.FieldLabel>
						<Input id="exercise-name" bind:value={name} placeholder="e.g. Incline dumbbell press" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="exercise-load-type">Load type</Field.FieldLabel>
						<NativeSelect.Root id="exercise-load-type" bind:value={loadType} class="w-full">
							{#each loadTypes as [value, label]}
								<NativeSelect.Option {value}>{label}</NativeSelect.Option>
							{/each}
						</NativeSelect.Root>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="exercise-rest">Default rest (seconds)</Field.FieldLabel>
						<Input
							id="exercise-rest"
							bind:value={restSeconds}
							inputmode="numeric"
							min="0"
							type="number"
						/>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="exercise-notes"
							>Notes <span class="text-muted-foreground">optional</span></Field.FieldLabel
						>
						<Input
							id="exercise-notes"
							bind:value={notes}
							placeholder="Technique cues or setup notes"
						/>
					</Field.Field>
					<Field.Field>
						<Button class="w-full" disabled={saving} onclick={save}>
							{#if saving}<Spinner data-icon="inline-start" />{/if}
							{saving ? 'Adding…' : 'Add exercise'}
						</Button>
					</Field.Field>
				</Field.FieldGroup>
				{#if message}<p class="text-muted-foreground mt-3 text-sm">{message}</p>{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<div class="flex items-center gap-2">
					<ActivityIcon /><Card.Title>Muscle map</Card.Title>
				</div>
				<Card.Description>Describe what each movement trains for volume analytics.</Card.Description
				>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="muscle-name">Add muscle</Field.FieldLabel>
						<div class="flex gap-2">
							<Input id="muscle-name" bind:value={muscleName} placeholder="e.g. Rear delts" />
							<Button variant="outline" disabled={muscleSaving} onclick={saveMuscle}>Add</Button>
						</div>
					</Field.Field>
					<Field.FieldGroup class="grid grid-cols-2 gap-3">
						<Field.Field>
							<Field.FieldLabel for="muscle-exercise">Exercise</Field.FieldLabel>
							<NativeSelect.Root id="muscle-exercise" bind:value={selectedExerciseId}>
								<NativeSelect.Option value="">Choose</NativeSelect.Option>
								{#each exercises as exercise}<NativeSelect.Option value={exercise.id}
										>{exercise.name}</NativeSelect.Option
									>{/each}
							</NativeSelect.Root>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="muscle-select">Muscle</Field.FieldLabel>
							<NativeSelect.Root id="muscle-select" bind:value={selectedMuscleId}>
								<NativeSelect.Option value="">Choose</NativeSelect.Option>
								{#each muscles as muscle}<NativeSelect.Option value={muscle.id}
										>{muscle.name}</NativeSelect.Option
									>{/each}
							</NativeSelect.Root>
						</Field.Field>
					</Field.FieldGroup>
					<Field.FieldGroup class="grid grid-cols-2 gap-3">
						<Field.Field>
							<Field.FieldLabel for="muscle-role">Role</Field.FieldLabel>
							<NativeSelect.Root id="muscle-role" bind:value={muscleRole}>
								<NativeSelect.Option value="primary">Primary</NativeSelect.Option>
								<NativeSelect.Option value="secondary">Secondary</NativeSelect.Option>
								<NativeSelect.Option value="stabilizer">Stabilizer</NativeSelect.Option>
							</NativeSelect.Root>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="muscle-contribution">Contribution</Field.FieldLabel>
							<Input
								id="muscle-contribution"
								bind:value={muscleContribution}
								min="0"
								max="1"
								step="0.1"
								type="number"
							/>
						</Field.Field>
					</Field.FieldGroup>
					<Button
						class="w-full"
						disabled={muscleSaving || exercises.length === 0 || muscles.length === 0}
						onclick={assignMuscle}
					>
						{#if muscleSaving}<Spinner data-icon="inline-start" />{/if}Assign muscle
					</Button>
				</Field.FieldGroup>
				{#if muscleMessage}<p class="text-muted-foreground mt-3 text-sm">{muscleMessage}</p>{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title>Your exercises</Card.Title>
				<Card.Description>{exercises.length} active</Card.Description>
			</Card.Header>
			<Card.Content class="p-0">
				<ul class="divide-border divide-y">
					{#each exercises as exercise}
						<li class="flex flex-col gap-1 px-6 py-4">
							<span class="font-medium">{exercise.name}</span>
							<span class="text-muted-foreground text-sm">
								{loadTypes.find(([value]) => value === exercise.loadType)?.[1] ?? exercise.loadType}
								· {exercise.defaultRestSeconds}s rest
							</span>
							{#if exerciseMuscles.some((assignment) => assignment.exerciseId === exercise.id)}
								<div class="mt-1 flex flex-wrap gap-1">
									{#each exerciseMuscles.filter((assignment) => assignment.exerciseId === exercise.id) as assignment}
										<span
											class="bg-secondary text-secondary-foreground rounded-md px-2 py-0.5 text-xs capitalize"
											>{assignment.muscleName} · {assignment.role}</span
										>
									{/each}
								</div>
							{/if}
						</li>
					{:else}
						<li class="text-muted-foreground px-6 py-5 text-sm">
							No exercises yet. Add your first movement above.
						</li>
					{/each}
				</ul>
			</Card.Content>
		</Card.Root>
	</div>

	{#snippet pending()}
		<div class="text-muted-foreground p-4 text-sm">Loading exercises…</div>
	{/snippet}
</svelte:boundary>
