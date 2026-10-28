<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import ChevronUpIcon from '@lucide/svelte/icons/chevron-up';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import LinkIcon from '@lucide/svelte/icons/link';
	import UnlinkIcon from '@lucide/svelte/icons/unlink';
	import ExercisePicker from '$lib/components/ExercisePicker.svelte';
	import PlanTargetForm, { type PlanTarget } from '$lib/components/plans/PlanTargetForm.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import type { SearchableExercise } from '$lib/domain/exercise-search';
	import { targetLabel } from '$lib/domain/set-label';
	import type { ExerciseMeasure } from '$lib/schemas/common';
	import {
		addExerciseToPlan,
		linkPlanSuperset,
		moveDayInPlan,
		moveExerciseInPlan,
		removeDayFromPlan,
		removeExerciseFromPlan,
		savePlanDay,
		savePlannedExercise
	} from '$lib/features/training/training.remote';

	type PlannedExercise = {
		id: string;
		name: string;
		primaryMuscles: string[];
		measure: string;
		setCount: number;
		minReps: number | null;
		maxReps: number | null;
		durationSeconds: number | null;
		restSeconds: number | null;
		targetRir: number | null;
		notes: string | null;
		/** Exercises sharing a group are done as a superset. */
		supersetGroup?: string | null;
	};
	type Day = {
		id: string;
		name: string;
		title: string | null;
		notes: string | null;
		exercises: PlannedExercise[];
	};

	let {
		day,
		index,
		dayCount,
		editable,
		library,
		onChanged
	}: {
		day: Day;
		index: number;
		dayCount: number;
		editable: boolean;
		library: (SearchableExercise & { defaultRestSeconds?: number; measure?: string })[];
		onChanged: () => Promise<void>;
	} = $props();

	let editingId = $state<string | null>(null);
	let pickedExerciseId = $state('');
	let renaming = $state(false);
	let dayName = $state('');
	let dayTitle = $state('');
	let dayNotes = $state('');
	let busy = $state(false);
	let error = $state('');

	// Supersets are lettered A, B… in the order they come in the day.
	const supersetLetters = $derived.by(() => {
		const groups = [...new Set(day.exercises.flatMap((exercise) => exercise.supersetGroup ?? []))];
		return Object.fromEntries(
			groups.map((group, index) => [group, String.fromCharCode(65 + index)])
		) as Record<string, string>;
	});

	const picked = $derived(library.find((exercise) => exercise.id === pickedExerciseId) ?? null);

	const DEFAULT_HOLD_SECONDS = 30;

	const measureOf = (exercise: { measure?: string }): ExerciseMeasure =>
		exercise.measure === 'duration' ? 'duration' : 'reps';

	/** A new target's amount: 8–12 reps, or a 30 s hold for timed exercises. */
	function defaultAmount(measure: ExerciseMeasure) {
		return measure === 'duration'
			? { minReps: null, maxReps: null, durationSeconds: DEFAULT_HOLD_SECONDS }
			: { minReps: 8, maxReps: 12, durationSeconds: null };
	}

	function toTarget(exercise: PlannedExercise): PlanTarget {
		const measure = measureOf(exercise);
		const current =
			measure === 'duration'
				? exercise.durationSeconds !== null && {
						minReps: null,
						maxReps: null,
						durationSeconds: exercise.durationSeconds
					}
				: exercise.minReps !== null && {
						minReps: exercise.minReps,
						maxReps: exercise.maxReps ?? exercise.minReps,
						durationSeconds: null
					};
		return {
			setCount: exercise.setCount || 3,
			...(current || defaultAmount(measure)),
			restSeconds: exercise.restSeconds ?? 90,
			targetRir: exercise.targetRir,
			notes: exercise.notes
		};
	}

	async function run(action: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await action();
			await onChanged();
			return true;
		} catch (cause) {
			error = errorMessage(cause, 'Something went wrong. Try again.');
			return false;
		} finally {
			busy = false;
		}
	}

	async function add(target: PlanTarget) {
		if (!picked) return;
		const ok = await run(() =>
			addExerciseToPlan({ planDayId: day.id, exerciseId: picked.id, ...target })
		);
		if (ok) pickedExerciseId = '';
	}

	async function update(id: string, target: PlanTarget) {
		const ok = await run(() => savePlannedExercise({ id, ...target }));
		if (ok) editingId = null;
	}

	function startRename() {
		dayName = day.name;
		dayTitle = day.title ?? '';
		dayNotes = day.notes ?? '';
		renaming = true;
	}

	async function saveRename() {
		if (!dayName.trim()) return void (error = 'Give the day a name.');
		const ok = await run(() =>
			savePlanDay({
				id: day.id,
				name: dayName,
				title: dayTitle.trim() || null,
				notes: dayNotes.trim() || null
			})
		);
		if (ok) renaming = false;
	}
</script>

<Card.Root>
	<Card.Header>
		<div class="flex items-start justify-between gap-2">
			<div class="flex min-w-0 flex-col gap-0.5">
				<Card.Title class="truncate">
					{day.name}
					{#if day.title}<span class="text-muted-foreground font-normal">· {day.title}</span>{/if}
				</Card.Title>
				<Card.Description>
					{day.exercises.length}
					{day.exercises.length === 1 ? 'exercise' : 'exercises'} · {day.exercises.reduce(
						(total, exercise) => total + exercise.setCount,
						0
					)} sets
				</Card.Description>
			</div>
			{#if editable}
				<div class="flex shrink-0 items-center">
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={`Rename ${day.name}`}
						disabled={busy}
						onclick={startRename}><PencilIcon /></Button
					>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={`Move ${day.name} earlier`}
						disabled={busy || index === 0}
						onclick={() => run(() => moveDayInPlan({ id: day.id, direction: 'up' }))}
						><ChevronUpIcon /></Button
					>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={`Move ${day.name} later`}
						disabled={busy || index === dayCount - 1}
						onclick={() => run(() => moveDayInPlan({ id: day.id, direction: 'down' }))}
						><ChevronDownIcon /></Button
					>
					<Button
						variant="ghost"
						size="icon-sm"
						class="text-destructive"
						aria-label={`Remove ${day.name}`}
						disabled={busy || dayCount <= 1 || day.exercises.length > 0}
						onclick={() => run(() => removeDayFromPlan({ id: day.id }))}><TrashIcon /></Button
					>
				</div>
			{/if}
		</div>
		{#if day.notes && !renaming}<p class="text-muted-foreground text-sm">{day.notes}</p>{/if}
	</Card.Header>

	<Card.Content class="flex flex-col gap-3">
		{#if renaming}
			<Field.FieldGroup class="bg-muted/40 gap-3 rounded-xl p-3">
				<Field.FieldGroup class="grid grid-cols-2 gap-3">
					<Field.Field>
						<Field.FieldLabel for={`${day.id}-name`}>Label</Field.FieldLabel>
						<Input id={`${day.id}-name`} bind:value={dayName} maxlength={120} />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for={`${day.id}-title`}>Focus</Field.FieldLabel>
						<Input
							id={`${day.id}-title`}
							bind:value={dayTitle}
							maxlength={160}
							placeholder="Chest + Triceps"
						/>
					</Field.Field>
				</Field.FieldGroup>
				<Field.Field>
					<Field.FieldLabel for={`${day.id}-notes`}>Coach notes for this day</Field.FieldLabel>
					<Input id={`${day.id}-notes`} bind:value={dayNotes} maxlength={2000} />
				</Field.Field>
				<div class="grid grid-cols-2 gap-2">
					<Button variant="outline" disabled={busy} onclick={() => (renaming = false)}
						>Cancel</Button
					>
					<Button disabled={busy} onclick={saveRename}>
						{#if busy}<Spinner data-icon="inline-start" />{/if}Save day
					</Button>
				</div>
			</Field.FieldGroup>
		{/if}

		{#if day.exercises.length}
			<ol class="divide-border border-border flex flex-col divide-y rounded-xl border">
				{#each day.exercises as exercise, position (exercise.id)}
					{@const superset = exercise.supersetGroup
						? supersetLetters[exercise.supersetGroup]
						: null}
					<li class="flex flex-col gap-3 p-3 {superset ? 'border-l-highlight/70 border-l-2' : ''}">
						<button
							type="button"
							class="flex w-full items-start gap-3 text-left disabled:cursor-default"
							disabled={!editable}
							aria-expanded={editingId === exercise.id}
							onclick={() => (editingId = editingId === exercise.id ? null : exercise.id)}
						>
							<span
								class="bg-muted text-muted-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums"
								>{position + 1}</span
							>
							<span class="flex min-w-0 flex-1 flex-col gap-0.5">
								<span class="text-sm font-medium">{exercise.name}</span>
								{#if superset}
									<span class="text-highlight text-xs font-medium">Superset {superset}</span>
								{/if}
								{#if exercise.notes}
									<span class="text-muted-foreground text-xs">{exercise.notes}</span>
								{/if}
							</span>
							<span class="flex shrink-0 flex-col items-end gap-0.5 text-right">
								<span class="text-sm font-semibold tabular-nums">{targetLabel(exercise)}</span>
								<span class="text-muted-foreground text-xs tabular-nums">
									{exercise.restSeconds ?? 90}s{exercise.targetRir !== null
										? ` · RIR ${exercise.targetRir}`
										: ''}
								</span>
							</span>
						</button>
						{#if editable && editingId === exercise.id}
							<div class="bg-muted/40 flex flex-col gap-3 rounded-xl p-3">
								<PlanTargetForm
									idPrefix={`edit-${exercise.id}`}
									measure={measureOf(exercise)}
									initial={toTarget(exercise)}
									submitLabel="Save"
									{busy}
									onSubmit={(target) => update(exercise.id, target)}
									onCancel={() => (editingId = null)}
								/>
								<div class="flex items-center justify-between gap-2">
									<div class="flex gap-1">
										<Button
											variant="ghost"
											size="sm"
											disabled={busy || position === 0}
											onclick={() =>
												run(() => moveExerciseInPlan({ id: exercise.id, direction: 'up' }))}
											><ChevronUpIcon data-icon="inline-start" />Earlier</Button
										>
										<Button
											variant="ghost"
											size="sm"
											disabled={busy || position === day.exercises.length - 1}
											onclick={() =>
												run(() => moveExerciseInPlan({ id: exercise.id, direction: 'down' }))}
											><ChevronDownIcon data-icon="inline-start" />Later</Button
										>
									</div>
									<Button
										variant="ghost"
										size="sm"
										class="text-destructive"
										disabled={busy}
										onclick={() => run(() => removeExerciseFromPlan({ id: exercise.id }))}
										><TrashIcon data-icon="inline-start" />Remove</Button
									>
								</div>
								{#if superset}
									<Button
										variant="outline"
										size="sm"
										disabled={busy}
										onclick={() => run(() => linkPlanSuperset({ id: exercise.id, linked: false }))}
										><UnlinkIcon data-icon="inline-start" />Take out of superset {superset}</Button
									>
								{/if}
								{#if position < day.exercises.length - 1 && (!superset || day.exercises[position + 1].supersetGroup !== exercise.supersetGroup)}
									<Button
										variant="outline"
										size="sm"
										disabled={busy}
										onclick={() => run(() => linkPlanSuperset({ id: exercise.id, linked: true }))}
										><LinkIcon data-icon="inline-start" />Superset with {day.exercises[position + 1]
											.name}</Button
									>
								{/if}
							</div>
						{/if}
					</li>
				{/each}
			</ol>
		{:else}
			<p class="text-muted-foreground text-sm">No exercises yet.</p>
		{/if}

		{#if editable}
			{#if picked}
				<div class="border-primary/40 bg-primary/5 flex flex-col gap-3 rounded-xl border p-3">
					<div class="flex flex-col gap-0.5">
						<span class="text-sm font-medium">{picked.name}</span>
						<span class="text-muted-foreground text-xs">Adding to {day.name}</span>
					</div>
					{#key picked.id}
						<PlanTargetForm
							idPrefix={`add-${day.id}`}
							measure={measureOf(picked)}
							initial={{
								setCount: 3,
								...defaultAmount(measureOf(picked)),
								restSeconds: picked.defaultRestSeconds ?? 90,
								targetRir: null,
								notes: null
							}}
							submitLabel={`Add to ${day.name}`}
							{busy}
							onSubmit={add}
							onCancel={() => (pickedExerciseId = '')}
						/>
					{/key}
				</div>
			{:else}
				<ExercisePicker
					id={`add-exercise-${day.id}`}
					exercises={library}
					bind:value={pickedExerciseId}
					placeholder={`+ Add exercise to ${day.name}`}
				/>
			{/if}
		{/if}
		{#if error}<p class="text-destructive text-sm">{error}</p>{/if}
	</Card.Content>
</Card.Root>
