<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { page } from '$app/state';
	import { invalidateAll } from '$app/navigation';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ChartLineIcon from '@lucide/svelte/icons/chart-line';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { Switch } from '$lib/components/ui/switch';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { isAssisted } from '$lib/domain/assisted';
	import {
		LOAD_TYPES,
		categoryLabel,
		equipmentLabel,
		levelLabel
	} from '$lib/domain/exercise-labels';
	import { parseDecimal } from '$lib/domain/numbers';
	import {
		addMuscle,
		getExerciseDetailData,
		saveExerciseUnilateral,
		getMuscles,
		saveExerciseLoadType,
		saveExerciseMeasure,
		setExerciseMuscle
	} from '$lib/features/library/library.remote';
	import { getExerciseProgressData } from '$lib/features/workouts/workouts.remote';

	type Role = 'primary' | 'secondary' | 'stabilizer';

	// One await for all of the page's queries: they load in parallel and resolve together.
	const [exercise, muscles, progress] = $derived(
		await Promise.all([
			getExerciseDetailData(page.params.id!),
			getMuscles(),
			getExerciseProgressData(page.params.id!)
		])
	);
	const steps = $derived(
		exercise?.instructions
			?.split('\n')
			.map((step) => step.trim())
			.filter(Boolean) ?? []
	);
	const byRole = (role: string) => exercise?.muscles.filter((muscle) => muscle.role === role) ?? [];
	const facts = $derived(
		exercise
			? [
					{ label: 'Default rest', value: `${exercise.defaultRestSeconds}s` },
					{ label: 'Level', value: levelLabel(exercise.level) ?? '—' },
					{
						label: 'Movement',
						value: [exercise.mechanic, exercise.force].filter(Boolean).join(' · ') || '—'
					}
				]
			: []
	);

	let mapOpen = $state(false);
	let muscleId = $state('');
	let role = $state<Role>('primary');
	let contribution = $state('1');
	let newMuscle = $state('');
	let saving = $state(false);
	let message = $state('');
	let measureSaving = $state(false);
	let measureMessage = $state('');

	async function changeMeasure(value: string) {
		if (!exercise || (value !== 'reps' && value !== 'duration') || value === exercise.measure)
			return;
		measureSaving = true;
		measureMessage = '';
		try {
			await saveExerciseMeasure({ id: exercise.id, measure: value });
			await invalidateAll();
		} catch {
			measureMessage = 'Could not change how this exercise is tracked. Try again.';
		} finally {
			measureSaving = false;
		}
	}

	let sidesSaving = $state(false);
	let sidesMessage = $state('');

	async function changeUnilateral(value: boolean) {
		if (!exercise || value === (exercise.unilateral === 1)) return;
		sidesSaving = true;
		sidesMessage = '';
		try {
			await saveExerciseUnilateral({ id: exercise.id, unilateral: value });
			await invalidateAll();
		} catch {
			sidesMessage = 'Could not change how sides are logged. Try again.';
		} finally {
			sidesSaving = false;
		}
	}

	let loadTypeSaving = $state(false);
	let loadTypeMessage = $state('');

	async function changeLoadType(value: string) {
		const loadType = LOAD_TYPES.find(([key]) => key === value)?.[0];
		if (!exercise || !loadType || loadType === exercise.loadType) return;
		loadTypeSaving = true;
		loadTypeMessage = '';
		try {
			await saveExerciseLoadType({ id: exercise.id, loadType });
			await invalidateAll();
		} catch {
			loadTypeMessage = 'Could not change how the weight is tracked. Try again.';
		} finally {
			loadTypeSaving = false;
		}
	}

	async function createMuscle() {
		if (!newMuscle.trim()) return;
		saving = true;
		try {
			const created = await addMuscle({ name: newMuscle });
			muscleId = created.id;
			newMuscle = '';
			await invalidateAll();
		} catch (error) {
			message = errorMessage(error, 'Could not add that muscle.');
		} finally {
			saving = false;
		}
	}

	async function assign() {
		const share = parseDecimal(contribution);
		if (!exercise || !muscleId || share === null || share < 0 || share > 1) {
			message = 'Choose a muscle and a contribution from 0 to 1.';
			return;
		}
		saving = true;
		message = '';
		try {
			await setExerciseMuscle({
				exerciseId: exercise.id,
				muscleId,
				role,
				contribution: share
			});
			message = 'Muscle map updated.';
			await invalidateAll();
		} catch (error) {
			message = errorMessage(error, 'Could not update the muscle map.');
		} finally {
			saving = false;
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<Button href="/exercises" variant="ghost" size="sm" class="self-start">
			<ArrowLeftIcon data-icon="inline-start" />Exercises
		</Button>
		{#if exercise}
			<header class="flex flex-col gap-2">
				<div class="flex flex-wrap gap-1.5">
					<Badge variant="outline">{categoryLabel(exercise.category).toUpperCase()}</Badge>
					{#if equipmentLabel(exercise.equipmentCategory)}
						<Badge variant="secondary">{equipmentLabel(exercise.equipmentCategory)}</Badge>
					{/if}
					{#if !exercise.libraryId}<Badge variant="secondary">Custom</Badge>{/if}
				</div>
				<h1 class="text-3xl font-semibold tracking-tight">{exercise.name}</h1>
				{#if exercise.alternativeName}
					<p class="text-muted-foreground text-sm">Also called {exercise.alternativeName}</p>
				{/if}
			</header>

			<div class="grid grid-cols-2 gap-3">
				{#each facts as fact (fact.label)}
					<div class="bg-card border-border flex flex-col gap-0.5 rounded-xl border p-3">
						<span class="text-muted-foreground text-xs">{fact.label}</span>
						<span class="text-sm font-medium capitalize">{fact.value}</span>
					</div>
				{/each}
			</div>

			{#if progress && progress.sessions.length > 0}
				<Card.Root size="sm" class="border-primary/30">
					<Card.Header class="gap-1">
						<Card.Title class="text-base">
							{progress.sessions.length}
							{progress.sessions.length === 1 ? 'session' : 'sessions'} logged
						</Card.Title>
						<Card.Description>
							See every set, reps, weight, personal records and trend charts.
						</Card.Description>
					</Card.Header>
					<Card.Content class="pt-0">
						<Button href={`/progress/${exercise.id}`} class="w-full">
							<ChartLineIcon data-icon="inline-start" />View progress & set history
						</Button>
					</Card.Content>
				</Card.Root>
			{/if}

			<section
				class="bg-card border-border flex flex-col gap-2.5 rounded-xl border p-3"
				aria-labelledby="measure-heading"
			>
				<div class="flex items-center justify-between gap-3">
					<div class="flex flex-col gap-0.5">
						<h2 id="measure-heading" class="text-sm font-medium">Sets are tracked by</h2>
						<p class="text-muted-foreground text-xs">
							{exercise.measure === 'duration'
								? 'Plans set a time per set; workouts log how long each set lasted.'
								: 'Plans set a rep range; workouts log reps and weight.'}
						</p>
					</div>
					{#if measureSaving}<Spinner class="text-muted-foreground shrink-0" />{/if}
				</div>
				<ToggleGroup.Root
					type="single"
					variant="outline"
					class="w-full"
					bind:value={() => exercise.measure, changeMeasure}
					disabled={measureSaving}
					aria-labelledby="measure-heading"
				>
					<ToggleGroup.Item value="reps" class="flex-1">Reps</ToggleGroup.Item>
					<ToggleGroup.Item value="duration" class="flex-1">Time</ToggleGroup.Item>
				</ToggleGroup.Root>
				{#if measureMessage}<p class="text-destructive text-sm">{measureMessage}</p>{/if}
			</section>

			<section
				class="bg-card border-border flex flex-col gap-2.5 rounded-xl border p-3"
				aria-labelledby="load-type-heading"
			>
				<div class="flex items-center justify-between gap-3">
					<div class="flex flex-col gap-0.5">
						<h2 id="load-type-heading" class="text-sm font-medium">Weight is tracked as</h2>
						<p class="text-muted-foreground text-xs">
							{isAssisted(exercise.loadType)
								? 'The weight you log helps you up, so less weight means you got stronger.'
								: 'For assisted dip or pull-up machines, choose Assisted: less weight then counts as progress.'}
						</p>
					</div>
					{#if loadTypeSaving}<Spinner class="text-muted-foreground shrink-0" />{/if}
				</div>
				<AppSelect
					id="load-type"
					bind:value={() => exercise.loadType, changeLoadType}
					disabled={loadTypeSaving}
					options={LOAD_TYPES.map(([value, label]) => ({ value, label }))}
				/>
				{#if loadTypeMessage}<p class="text-destructive text-sm">{loadTypeMessage}</p>{/if}
			</section>

			<section class="bg-card border-border flex flex-col gap-2.5 rounded-xl border p-3">
				<Field.Field orientation="horizontal">
					<Field.FieldContent>
						<Field.FieldLabel for="unilateral">Each side separately</Field.FieldLabel>
						<Field.FieldDescription
							>For one-arm or one-leg work like concentration curls: log a weight and {exercise.measure ===
							'duration'
								? 'time'
								: 'reps'} for your right and left side, and track each side's progress.</Field.FieldDescription
						>
					</Field.FieldContent>
					{#if sidesSaving}<Spinner class="text-muted-foreground shrink-0" />{/if}
					<Switch
						id="unilateral"
						checked={exercise.unilateral === 1}
						disabled={sidesSaving}
						onCheckedChange={changeUnilateral}
					/>
				</Field.Field>
				{#if sidesMessage}<p class="text-destructive text-sm">{sidesMessage}</p>{/if}
			</section>

			<Card.Root>
				<Card.Header>
					<Card.Title>Muscles worked</Card.Title>
					<Card.Description
						>Primary muscles count fully toward weekly volume; secondary count half.</Card.Description
					>
				</Card.Header>
				<Card.Content class="flex flex-col gap-3">
					{#each [['primary', 'Primary'], ['secondary', 'Secondary'], ['stabilizer', 'Stabilizers']] as [key, label] (key)}
						{#if byRole(key).length}
							<div class="flex flex-col gap-1.5">
								<span class="text-muted-foreground text-xs">{label}</span>
								<div class="flex flex-wrap gap-1.5">
									{#each byRole(key) as muscle (muscle.muscleId)}
										<Badge variant={key === 'primary' ? 'default' : 'secondary'}>
											{muscle.name}
											{#if muscle.contribution !== (key === 'primary' ? 1 : 0.5)}· {muscle.contribution}{/if}
										</Badge>
									{/each}
								</div>
							</div>
						{/if}
					{/each}
					{#if exercise.muscles.length === 0}
						<p class="text-muted-foreground text-sm">No muscles mapped yet.</p>
					{/if}
				</Card.Content>
				<Card.Footer class="flex flex-col items-stretch gap-3">
					{#if mapOpen}
						<Field.FieldGroup>
							<Field.FieldGroup class="grid grid-cols-2 gap-3">
								<Field.Field>
									<Field.FieldLabel for="map-muscle">Muscle</Field.FieldLabel>
									<AppSelect
										id="map-muscle"
										bind:value={muscleId}
										options={[
											{ value: '', label: 'Choose' },
											...muscles.map((item) => ({ value: item.id, label: item.name }))
										]}
									/>
								</Field.Field>
								<Field.Field>
									<Field.FieldLabel for="map-role">Role</Field.FieldLabel>
									<AppSelect
										id="map-role"
										bind:value={role}
										options={[
											{ value: 'primary', label: 'Primary' },
											{ value: 'secondary', label: 'Secondary' },
											{ value: 'stabilizer', label: 'Stabilizer' }
										]}
									/>
								</Field.Field>
							</Field.FieldGroup>
							<Field.FieldGroup class="grid grid-cols-2 gap-3">
								<Field.Field>
									<Field.FieldLabel for="map-contribution">Contribution (0–1)</Field.FieldLabel>
									<Input id="map-contribution" bind:value={contribution} inputmode="decimal" />
								</Field.Field>
								<Field.Field>
									<Field.FieldLabel for="map-new-muscle">Missing a muscle?</Field.FieldLabel>
									<div class="flex gap-2">
										<Input id="map-new-muscle" bind:value={newMuscle} placeholder="Rear delts" />
										<Button variant="outline" disabled={saving} onclick={createMuscle}>Add</Button>
									</div>
								</Field.Field>
							</Field.FieldGroup>
							<Button disabled={saving} onclick={assign}>
								{#if saving}<Spinner data-icon="inline-start" />{/if}Save muscle
							</Button>
						</Field.FieldGroup>
					{:else}
						<Button variant="outline" onclick={() => (mapOpen = true)}>Adjust muscle map</Button>
					{/if}
					{#if message}<p class="text-muted-foreground text-sm">{message}</p>{/if}
				</Card.Footer>
			</Card.Root>

			{#if steps.length}
				<Card.Root>
					<Card.Header><Card.Title>How to do it</Card.Title></Card.Header>
					<Card.Content>
						<ol class="flex flex-col gap-3">
							{#each steps as step, index (index)}
								<li class="flex gap-3 text-sm">
									<span
										class="bg-primary/15 text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums"
										>{index + 1}</span
									>
									<span class="text-muted-foreground leading-relaxed">{step}</span>
								</li>
							{/each}
						</ol>
					</Card.Content>
				</Card.Root>
			{/if}

			{#if exercise.notes || exercise.personalCues}
				<Card.Root>
					<Card.Header><Card.Title>Your notes</Card.Title></Card.Header>
					<Card.Content class="flex flex-col gap-2 text-sm">
						{#if exercise.personalCues}<p>{exercise.personalCues}</p>{/if}
						{#if exercise.notes}<p class="text-muted-foreground">{exercise.notes}</p>{/if}
					</Card.Content>
				</Card.Root>
			{/if}

			<Button href={`/progress/${exercise.id}`} variant="secondary">
				<ChartLineIcon data-icon="inline-start" />History and records
			</Button>
			{#if exercise.libraryId}
				<p class="text-muted-foreground px-1 text-xs">
					From the public-domain free-exercise-db library.
				</p>
			{/if}
		{:else}
			<Empty.Root class="border-border border">
				<Empty.Header>
					<Empty.Media variant="icon"><DumbbellIcon /></Empty.Media>
					<Empty.Title>Exercise not found</Empty.Title>
					<Empty.Description>It may have been archived or restored away.</Empty.Description>
				</Empty.Header>
			</Empty.Root>
		{/if}
	</main>

	{#snippet pending()}
		<AppLoading label="Loading exercise" />
	{/snippet}
</svelte:boundary>
