<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { goto, invalidateAll } from '$app/navigation';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import LibraryIcon from '@lucide/svelte/icons/library';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import SearchIcon from '@lucide/svelte/icons/search';
	import XIcon from '@lucide/svelte/icons/x';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import * as InputGroup from '$lib/components/ui/input-group';
	import { Spinner } from '$lib/components/ui/spinner';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import {
		EQUIPMENT_CATEGORIES,
		EXERCISE_CATEGORIES,
		LOAD_TYPES,
		equipmentLabel,
		levelLabel
	} from '$lib/domain/exercise-labels';
	import { searchExercises } from '$lib/domain/exercise-search';
	import { parseDecimal } from '$lib/domain/numbers';
	import {
		addExercise,
		addMissingLibraryExercises,
		getExerciseSummaries,
		getLibraryStatus,
		getMuscles
	} from '$lib/features/library/library.remote';
	import { getPracticedExercisesData } from '$lib/features/workouts/workouts.remote';

	const PAGE_SIZE = 40;
	type LoadType = (typeof LOAD_TYPES)[number][0];

	// One await for all of the page's queries: they load in parallel and resolve together.
	const [exercises, muscles, libraryStatus, practiced] = $derived(
		await Promise.all([
			getExerciseSummaries(),
			getMuscles(),
			getLibraryStatus(),
			getPracticedExercisesData()
		])
	);
	const practicedById = $derived(new Map(practiced.map((item) => [item.exerciseId, item])));

	let query = $state('');
	let category = $state('');
	let muscle = $state('');
	let equipment = $state('');
	let onlyTrained = $state(false);
	let visibleCount = $state(PAGE_SIZE);

	const results = $derived.by(() => {
		const base = onlyTrained
			? exercises.filter((exercise) => practicedById.has(exercise.id))
			: exercises;
		return searchExercises(base, query, { category, muscle, equipment });
	});
	const visible = $derived(results.items.slice(0, visibleCount));
	const hasFilters = $derived(Boolean(query || category || muscle || equipment || onlyTrained));
	const muscleOptions = $derived([
		{ value: '', label: 'All muscles' },
		...muscles.map((item) => ({ value: item.name, label: item.name }))
	]);
	const equipmentOptions = [
		{ value: '', label: 'All equipment' },
		...EQUIPMENT_CATEGORIES.map(([value, label]) => ({ value, label }))
	];

	$effect(() => {
		// Any change to the search resets paging back to the first page of results.
		void [query, category, muscle, equipment, onlyTrained];
		visibleCount = PAGE_SIZE;
	});

	let createOpen = $state(false);
	let name = $state('');
	let loadType = $state<LoadType>('machine_stack');
	let measure = $state<'reps' | 'duration'>('reps');
	let restSeconds = $state('90');
	let notes = $state('');
	let saving = $state(false);
	let message = $state('');
	let libraryBusy = $state(false);
	let libraryMessage = $state('');

	function clearFilters() {
		query = '';
		category = '';
		muscle = '';
		equipment = '';
		onlyTrained = false;
	}

	async function create() {
		message = '';
		const defaultRestSeconds = parseDecimal(restSeconds);
		if (
			!name.trim() ||
			defaultRestSeconds === null ||
			!Number.isInteger(defaultRestSeconds) ||
			defaultRestSeconds < 0
		) {
			message = 'Enter an exercise name and a valid rest time.';
			return;
		}
		saving = true;
		try {
			const exercise = await addExercise({
				name,
				loadType,
				measure,
				defaultRestSeconds,
				notes: notes.trim() || undefined
			});
			await goto(`/exercises/${exercise.id}`);
		} catch (error) {
			message = errorMessage(error, 'Could not add exercise.');
		} finally {
			saving = false;
		}
	}

	async function restoreLibrary() {
		libraryBusy = true;
		libraryMessage = '';
		try {
			const result = await addMissingLibraryExercises({});
			libraryMessage =
				result.added > 0
					? `Added ${result.added} library exercises.`
					: 'Every library exercise is already here.';
			await invalidateAll();
		} catch (error) {
			libraryMessage = errorMessage(error, 'Could not add library exercises.');
		} finally {
			libraryBusy = false;
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex items-end justify-between gap-3">
			<div class="flex flex-col gap-1">
				<Badge variant="outline">LIBRARY</Badge>
				<h1 class="text-3xl font-semibold tracking-tight">Exercises</h1>
				<p class="text-muted-foreground text-sm">
					{exercises.length.toLocaleString()} movements · search by name, muscle or equipment.
				</p>
			</div>
			<Button
				size="sm"
				variant={createOpen ? 'secondary' : 'default'}
				aria-expanded={createOpen}
				onclick={() => (createOpen = !createOpen)}
			>
				{#if createOpen}<XIcon data-icon="inline-start" />Close{:else}<PlusIcon
						data-icon="inline-start"
					/>New{/if}
			</Button>
		</header>

		{#if createOpen}
			<Card.Root>
				<Card.Header>
					<Card.Title>Custom exercise</Card.Title>
					<Card.Description>For a machine or variation the library doesn't have.</Card.Description>
				</Card.Header>
				<Card.Content>
					<Field.FieldGroup>
						<Field.Field>
							<Field.FieldLabel for="exercise-name">Name</Field.FieldLabel>
							<Input id="exercise-name" bind:value={name} placeholder="e.g. Hammer Strength row" />
						</Field.Field>
						<Field.FieldGroup class="grid grid-cols-2 gap-3">
							<Field.Field>
								<Field.FieldLabel for="exercise-load-type">Load type</Field.FieldLabel>
								<AppSelect
									id="exercise-load-type"
									bind:value={loadType}
									options={LOAD_TYPES.map(([value, label]) => ({ value, label }))}
								/>
							</Field.Field>
							<Field.Field>
								<Field.FieldLabel for="exercise-rest">Rest (seconds)</Field.FieldLabel>
								<Input id="exercise-rest" bind:value={restSeconds} inputmode="numeric" />
							</Field.Field>
						</Field.FieldGroup>
						<Field.Field>
							<Field.FieldLabel id="exercise-measure-label">Sets are tracked by</Field.FieldLabel>
							<ToggleGroup.Root
								type="single"
								variant="outline"
								class="w-full"
								bind:value={
									() => measure,
									(value) => {
										// Tapping the selected option must not leave neither selected.
										if (value === 'reps' || value === 'duration') measure = value;
									}
								}
								aria-labelledby="exercise-measure-label"
							>
								<ToggleGroup.Item value="reps" class="flex-1">Reps</ToggleGroup.Item>
								<ToggleGroup.Item value="duration" class="flex-1">Time</ToggleGroup.Item>
							</ToggleGroup.Root>
							<Field.FieldDescription
								>Choose Time for holds, stretches and cardio: sets are logged as a duration.</Field.FieldDescription
							>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="exercise-notes"
								>Notes <span class="text-muted-foreground">optional</span></Field.FieldLabel
							>
							<Input id="exercise-notes" bind:value={notes} placeholder="Setup or technique cues" />
						</Field.Field>
					</Field.FieldGroup>
				</Card.Content>
				<Card.Footer class="flex flex-col items-stretch gap-2">
					<Button disabled={saving} onclick={create}>
						{#if saving}<Spinner data-icon="inline-start" />{/if}Create and map muscles
					</Button>
					{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
				</Card.Footer>
			</Card.Root>
		{/if}

		<section class="flex flex-col gap-3" aria-label="Search and filters">
			<InputGroup.Root>
				<InputGroup.Addon><SearchIcon /></InputGroup.Addon>
				<InputGroup.Input
					type="search"
					bind:value={query}
					placeholder="Bench, lats, kettlebell…"
					aria-label="Search exercises"
				/>
			</InputGroup.Root>
			<div class="-mx-4 overflow-x-auto px-4 pb-1">
				<ToggleGroup.Root
					type="single"
					variant="outline"
					size="sm"
					class="w-max"
					value={category}
					onValueChange={(value) => (category = value)}
					aria-label="Category"
				>
					<ToggleGroup.Item value="">All</ToggleGroup.Item>
					{#each EXERCISE_CATEGORIES as [value, label] (value)}
						<ToggleGroup.Item {value}>{label}</ToggleGroup.Item>
					{/each}
				</ToggleGroup.Root>
			</div>
			<div class="grid grid-cols-2 gap-2">
				<AppSelect id="filter-muscle" bind:value={muscle} options={muscleOptions} />
				<AppSelect id="filter-equipment" bind:value={equipment} options={equipmentOptions} />
			</div>
			<div class="flex items-center justify-between gap-2 px-1 text-sm">
				<div class="flex items-center gap-2">
					<span class="text-muted-foreground" aria-live="polite">
						{results.total.toLocaleString()}
						{results.total === 1 ? 'exercise' : 'exercises'}
					</span>
					{#if practicedById.size > 0}
						<Button
							variant={onlyTrained ? 'default' : 'outline'}
							size="sm"
							class="h-7 rounded-full px-2.5 text-xs"
							onclick={() => (onlyTrained = !onlyTrained)}
						>
							Trained ({practicedById.size})
						</Button>
					{/if}
				</div>
				{#if hasFilters}
					<Button variant="ghost" size="sm" onclick={clearFilters}>Clear filters</Button>
				{/if}
			</div>
		</section>

		{#if visible.length}
			<ul
				class="bg-card border-border divide-border flex flex-col divide-y overflow-hidden rounded-2xl border"
			>
				{#each visible as exercise (exercise.id)}
					{@const trained = practicedById.get(exercise.id)}
					<li>
						<a
							href={`/exercises/${exercise.id}`}
							class="hover:bg-muted/50 active:bg-muted/70 flex items-center gap-3 px-4 py-3 transition-colors"
						>
							<span class="flex min-w-0 flex-1 flex-col gap-0.5">
								<span class="truncate text-sm font-medium">{exercise.name}</span>
								<span class="text-muted-foreground truncate text-xs">
									{[exercise.primaryMuscles.join(', '), equipmentLabel(exercise.equipmentCategory)]
										.filter(Boolean)
										.join(' · ') || 'No muscles mapped yet'}
								</span>
							</span>
							{#if trained}
								<Badge variant="secondary" class="shrink-0 tabular-nums">
									{trained.sessionCount}× · {trained.headline}
								</Badge>
							{:else if !exercise.isLibrary}
								<Badge variant="secondary">Custom</Badge>
							{:else if exercise.level}
								<Badge variant="outline">{levelLabel(exercise.level)}</Badge>
							{/if}
							<ChevronRightIcon class="text-muted-foreground size-4 shrink-0" />
						</a>
					</li>
				{/each}
			</ul>
			{#if results.total > visible.length}
				<Button variant="outline" onclick={() => (visibleCount += PAGE_SIZE)}>
					Show {Math.min(PAGE_SIZE, results.total - visible.length)} more
				</Button>
			{/if}
		{:else}
			<Empty.Root class="border-border border">
				<Empty.Header>
					<Empty.Media variant="icon"><SearchIcon /></Empty.Media>
					<Empty.Title>No exercise matches</Empty.Title>
					<Empty.Description>Try fewer words, or create it as a custom exercise.</Empty.Description>
				</Empty.Header>
				<Empty.Content>
					<Button variant="outline" onclick={clearFilters}>Clear filters</Button>
				</Empty.Content>
			</Empty.Root>
		{/if}

		<div class="text-muted-foreground flex items-center justify-between gap-3 px-1 text-xs">
			<span class="flex items-center gap-1.5">
				<LibraryIcon class="size-3.5" />
				{libraryStatus.installed} of {libraryStatus.available} library exercises installed
			</span>
			{#if libraryStatus.installed < libraryStatus.available}
				<Button variant="outline" size="sm" disabled={libraryBusy} onclick={restoreLibrary}>
					{#if libraryBusy}<Spinner data-icon="inline-start" />{/if}Add missing
				</Button>
			{/if}
		</div>
		{#if libraryMessage}<p class="text-muted-foreground px-1 text-xs">{libraryMessage}</p>{/if}
	</main>

	{#snippet pending()}
		<AppLoading label="Loading exercises" />
	{/snippet}
</svelte:boundary>
