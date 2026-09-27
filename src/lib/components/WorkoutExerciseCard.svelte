<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { setLabel, targetLabel as formatTarget } from '$lib/domain/set-label';
	import { suggestNextSet } from '$lib/domain/set-flow';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import SkipForwardIcon from '@lucide/svelte/icons/skip-forward';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import ExercisePicker from '$lib/components/ExercisePicker.svelte';
	import SetLogger, {
		type EditedSet,
		type SetValues
	} from '$lib/components/workout/SetLogger.svelte';
	import type { SearchableExercise } from '$lib/domain/exercise-search';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import type { QueuedWorkoutSet } from '$lib/client/offline/workoutQueue';

	type SkipReason =
		'pain' | 'equipment_unavailable' | 'time' | 'coach_instruction' | 'fatigue' | 'other';
	type WorkoutSet = EditedSet & { plateConfigurationJson: string | null };

	let {
		onRemove,
		exercise,
		home = false,
		bars,
		plates,
		substitutionOptions,
		pendingSets,
		nextLabel,
		onNext,
		onLog,
		onUpdate,
		onDelete,
		onSubstitute,
		onToggleSkip
	}: {
		exercise: {
			id: string;
			exerciseId: string;
			name: string;
			loadType: string;
			/** 'duration' for timed exercises; missing on workouts saved offline before timing existed. */
			measure?: string;
			originalName: string | null;
			substitutionReason: string | null;
			restSeconds: number | null;
			target: {
				setCount: number;
				minReps: number | null;
				maxReps: number | null;
				durationSeconds?: number | null;
				targetRir: number | null;
				cue: string | null;
			} | null;
			isSkipped: number;
			skipReason: string | null;
			/** False for exercises added on the day; missing on older offline copies. */
			planned?: boolean;
			/** Name of the exercise this one was switched to mid-way. */
			continuedBy?: string | null;
			sets: WorkoutSet[];
			previousSets: WorkoutSet[];
		};
		/** Part of a home workout, where every exercise is added on the day and none is skipped. */
		home?: boolean;
		bars: { id: string; name: string; weightG: number }[];
		plates: { weightG: number; availableCount: number }[];
		substitutionOptions: SearchableExercise[];
		pendingSets: QueuedWorkoutSet[];
		/** Where the button after this exercise leads: `Next: Leverage Iso Row`, `Finish workout`. */
		nextLabel: string;
		onNext: () => void;
		onLog: (input: SetValues & { sessionExerciseId: string }) => Promise<void>;
		onUpdate: (input: SetValues & { id: string }) => Promise<void>;
		onDelete: (id: string) => Promise<void>;
		onSubstitute: (
			sessionExerciseId: string,
			exerciseId: string,
			reason: string | null
		) => Promise<void>;
		onToggleSkip: (
			sessionExerciseId: string,
			skipped: boolean,
			reason: SkipReason | null
		) => Promise<void>;
		/** Removes an exercise added on the day by mistake. */
		onRemove: (sessionExerciseId: string) => Promise<void>;
	} = $props();

	let message = $state('');
	let skipSaving = $state(false);
	let editing = $state<WorkoutSet | null>(null);
	let deletingId = $state<string | null>(null);
	let skipOpen = $state(false);
	let skipReason = $state<SkipReason>('other');
	let substituteOpen = $state(false);
	let substituteExerciseId = $state('');
	let substitutionReason = $state('');
	let substituteSaving = $state(false);
	// Carry on past the planned sets once the owner asks to.
	let extraSets = $state(false);

	const timed = $derived(exercise.measure === 'duration');
	const doneCount = $derived(exercise.sets.length + pendingSets.length);
	const setCount = $derived(exercise.target?.setCount ?? null);
	const targetReached = $derived(setCount !== null && doneCount >= setCount);
	const showDone = $derived(targetReached && !extraSets && !editing);
	const targetLabel = $derived.by(() => {
		const target = exercise.target;
		if (!target) return '';
		const amount = formatTarget({ ...target, durationSeconds: target.durationSeconds ?? null });
		return `${amount}${target.targetRir !== null ? ` · RIR ${target.targetRir}` : ''}`;
	});
	// Why this exercise is here when it is not simply the planned one.
	const contextLabel = $derived.by(() => {
		if (exercise.planned === false) return home ? null : 'Added today';
		if (!exercise.originalName) return null;
		const reason = exercise.substitutionReason ? ` (${exercise.substitutionReason})` : '';
		return `Instead of ${exercise.originalName}${reason}`;
	});
	// Exercises added on the day by mistake are removed rather than skipped.
	const canRemove = $derived(
		exercise.planned === false && exercise.sets.length === 0 && pendingSets.length === 0
	);
	// Offline copies from before timed sets have no durationSeconds.
	const pending = $derived(
		pendingSets.map((set) => ({ ...set, durationSeconds: set.durationSeconds ?? null }))
	);
	const loggedSets = $derived([...exercise.sets, ...pending]);
	const suggestion = $derived(suggestNextSet(loggedSets, exercise.previousSets, exercise.target));
	const heading = $derived(
		editing
			? `Correcting set ${editing.position + 1}`
			: setCount !== null && doneCount < setCount
				? `Set ${doneCount + 1} of ${setCount}`
				: `Set ${doneCount + 1}`
	);
	const lastSession = $derived(
		exercise.previousSets.length ? exercise.previousSets.map(setLabel).join(' · ') : null
	);
	// Replacement alternatives that train the same primary muscle come first.
	const replacementOptions = $derived.by(() => {
		const current = substitutionOptions.find((option) => option.id === exercise.exerciseId);
		const targets = new Set(current?.primaryMuscles ?? []);
		const others = substitutionOptions.filter((option) => option.id !== exercise.exerciseId);
		const trainsTarget = (option: SearchableExercise) =>
			option.primaryMuscles?.some((muscle) => targets.has(muscle)) ?? false;
		return [...others.filter(trainsTarget), ...others.filter((option) => !trainsTarget(option))];
	});

	async function submit(values: SetValues) {
		message = '';
		if (editing) {
			await onUpdate({ id: editing.id, ...values });
			editing = null;
			return;
		}
		await onLog({ sessionExerciseId: exercise.id, ...values });
	}

	async function remove(id: string) {
		deletingId = id;
		message = '';
		try {
			await onDelete(id);
			if (editing?.id === id) editing = null;
		} catch (error) {
			message = errorMessage(error, 'Could not remove the set.');
		} finally {
			deletingId = null;
		}
	}

	async function withSkipSaving(action: () => Promise<void>, fallback: string) {
		skipSaving = true;
		message = '';
		try {
			await action();
		} catch (error) {
			message = errorMessage(error, fallback);
		} finally {
			skipSaving = false;
		}
	}

	async function substitute() {
		if (!substituteExerciseId) {
			message = 'Choose a replacement exercise.';
			return;
		}
		substituteSaving = true;
		message = '';
		try {
			await onSubstitute(exercise.id, substituteExerciseId, substitutionReason.trim() || null);
			substituteOpen = false;
			substituteExerciseId = '';
			substitutionReason = '';
		} catch (error) {
			message = errorMessage(error, 'Could not replace the exercise.');
		} finally {
			substituteSaving = false;
		}
	}
</script>

<section class="bg-card border-border flex flex-col gap-4 rounded-2xl border p-4 shadow-sm">
	<header class="flex flex-col gap-1.5">
		<h2 class="text-xl font-semibold tracking-tight">{exercise.name}</h2>
		{#if exercise.isSkipped === 1}
			<p class="text-muted-foreground text-sm">
				Skipped{exercise.skipReason ? ` · ${exercise.skipReason.replaceAll('_', ' ')}` : ''}
			</p>
		{:else}
			{#if contextLabel}<p class="text-muted-foreground text-sm">{contextLabel}</p>{/if}
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
				{#if exercise.target}<span class="font-medium tabular-nums">{targetLabel}</span>{/if}
				<span class="text-muted-foreground tabular-nums">{exercise.restSeconds ?? 90}s rest</span>
			</div>
			{#if setCount !== null}
				<div class="flex gap-1.5 pt-1" aria-label={`${doneCount} of ${setCount} sets done`}>
					{#each Array.from({ length: Math.max(setCount, doneCount) }, (_, index) => index) as index (index)}
						<span class="h-1.5 flex-1 rounded-full {index < doneCount ? 'bg-primary' : 'bg-muted'}"
						></span>
					{/each}
				</div>
			{/if}
			{#if exercise.target?.cue}
				<p class="text-muted-foreground border-primary/50 border-l-2 pl-2 text-sm">
					{exercise.target.cue}
				</p>
			{/if}
		{/if}
	</header>

	{#if exercise.isSkipped === 1}
		<Button
			class="w-full"
			variant="outline"
			disabled={skipSaving}
			onclick={() =>
				withSkipSaving(
					() => onToggleSkip(exercise.id, false, null),
					'Could not update the exercise.'
				)}
		>
			{#if skipSaving}<Spinner data-icon="inline-start" />{:else}<UndoIcon
					data-icon="inline-start"
				/>{/if}Return to workout
		</Button>
		<Button class="w-full" onclick={onNext}
			>{nextLabel}<ArrowRightIcon data-icon="inline-end" /></Button
		>
	{:else if exercise.continuedBy}
		<p class="text-muted-foreground text-sm">
			Switched to {exercise.continuedBy} after {doneCount}
			{doneCount === 1 ? 'set' : 'sets'}.
		</p>
		<Button class="w-full" onclick={onNext}
			>{nextLabel}<ArrowRightIcon data-icon="inline-end" /></Button
		>
	{:else if showDone}
		<div class="flex flex-col items-center gap-4 py-2 text-center">
			<CircleCheckIcon class="text-primary size-12" />
			<div class="flex flex-col gap-1">
				<p class="text-lg font-semibold">All {setCount} sets done</p>
				<p class="text-muted-foreground text-sm">Nice work. Move on, or keep going.</p>
			</div>
			<Button class="h-14 w-full text-lg" onclick={onNext}
				>{nextLabel}<ArrowRightIcon data-icon="inline-end" /></Button
			>
			<Button variant="outline" class="h-12 w-full" onclick={() => (extraSets = true)}
				><PlusIcon data-icon="inline-start" />Do another set</Button
			>
		</div>
	{:else}
		{#key `${doneCount}-${editing?.id ?? ''}`}
			<SetLogger
				id={exercise.id}
				loadType={exercise.loadType}
				{timed}
				{heading}
				{suggestion}
				{lastSession}
				{editing}
				{bars}
				{plates}
				onSubmit={submit}
				onCancelEdit={() => (editing = null)}
			/>
		{/key}
		{#if !editing && (targetReached || (setCount === null && doneCount > 0))}
			<Button variant="outline" class="h-12 w-full" onclick={onNext}
				>{nextLabel}<ArrowRightIcon data-icon="inline-end" /></Button
			>
		{/if}
	{/if}

	{#if loggedSets.length && exercise.isSkipped !== 1}
		<div class="border-border flex flex-col gap-1 border-t pt-3">
			<span class="text-muted-foreground text-xs font-medium tracking-wider">TODAY</span>
			{#each exercise.sets as set, index (set.id)}
				<div
					class="flex min-h-10 items-center justify-between gap-2 rounded-md px-1 {editing?.id ===
					set.id
						? 'bg-muted'
						: ''}"
				>
					<span class="text-sm tabular-nums">
						<span class="text-muted-foreground mr-2">{set.position + 1}</span>{setLabel(
							set
						)}{#if set.type !== 'working'}<span
								class="text-muted-foreground ml-2 text-xs capitalize">{set.type}</span
							>{/if}{#if set.rir !== null}<span class="text-muted-foreground ml-2 text-xs"
								>RIR {set.rir}</span
							>{/if}
					</span>
					<div class="flex items-center">
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label={`Edit set ${set.position + 1}`}
							onclick={() => (editing = set)}><PencilIcon /></Button
						>
						{#if index === exercise.sets.length - 1}
							<Button
								variant="ghost"
								size="icon-sm"
								class="text-destructive"
								disabled={deletingId === set.id}
								aria-label={`Remove set ${set.position + 1}`}
								onclick={() => remove(set.id)}
								>{#if deletingId === set.id}<Spinner />{:else}<TrashIcon />{/if}</Button
							>
						{/if}
					</div>
				</div>
			{/each}
			{#each pending as set (set.id)}
				<div class="flex min-h-10 items-center justify-between gap-2 px-1">
					<span class="text-sm tabular-nums">{setLabel(set)}</span>
					<Badge variant="outline">Waiting to sync</Badge>
				</div>
			{/each}
		</div>
	{/if}

	{#if exercise.isSkipped !== 1}
		{#if substituteOpen}
			<div class="bg-muted/40 border-border flex flex-col gap-3 rounded-xl border p-3">
				{#if exercise.sets.length}
					<p class="text-muted-foreground text-sm">
						Your {exercise.sets.length} logged {exercise.sets.length === 1
							? 'set stays'
							: 'sets stay'}
						with {exercise.name}; the remaining sets continue with the new exercise.
					</p>
				{/if}
				<Field.Field>
					<Field.FieldLabel for={`${exercise.id}-replacement`}>Replacement</Field.FieldLabel>
					<ExercisePicker
						id={`${exercise.id}-replacement`}
						exercises={replacementOptions}
						bind:value={substituteExerciseId}
						placeholder="Choose replacement"
					/>
				</Field.Field>
				<Field.Field>
					<Field.FieldLabel for={`${exercise.id}-substitution-reason`}>Reason</Field.FieldLabel>
					<Input
						id={`${exercise.id}-substitution-reason`}
						bind:value={substitutionReason}
						maxlength={300}
						placeholder={exercise.sets.length
							? 'Too hard, form breaking down…'
							: 'Machine occupied, discomfort…'}
					/>
				</Field.Field>
				<div class="grid grid-cols-2 gap-2">
					<Button variant="ghost" onclick={() => (substituteOpen = false)}>Cancel</Button>
					<Button disabled={substituteSaving} onclick={substitute}>
						{#if substituteSaving}<Spinner data-icon="inline-start" />{:else}<RefreshCwIcon
								data-icon="inline-start"
							/>{/if}{exercise.sets.length ? 'Switch' : 'Replace'}
					</Button>
				</div>
			</div>
		{/if}
		{#if skipOpen}
			<div class="bg-muted/40 border-border flex flex-col gap-3 rounded-xl border p-3">
				<Field.Field>
					<Field.FieldLabel for={`${exercise.id}-skip-reason`}
						>Why are you skipping?</Field.FieldLabel
					>
					<AppSelect
						id={`${exercise.id}-skip-reason`}
						bind:value={skipReason}
						options={[
							{ value: 'pain', label: 'Pain' },
							{ value: 'equipment_unavailable', label: 'Equipment unavailable' },
							{ value: 'time', label: 'Time' },
							{ value: 'coach_instruction', label: 'Coach instruction' },
							{ value: 'fatigue', label: 'Fatigue' },
							{ value: 'other', label: 'Other' }
						]}
					/>
				</Field.Field>
				<Button
					variant="destructive"
					disabled={skipSaving}
					onclick={() =>
						withSkipSaving(async () => {
							await onToggleSkip(exercise.id, true, skipReason);
							skipOpen = false;
						}, 'Could not skip the exercise.')}
				>
					{#if skipSaving}<Spinner data-icon="inline-start" />{/if}Confirm skip
				</Button>
			</div>
		{/if}
		<div class="flex flex-wrap justify-center gap-1">
			{#if !exercise.continuedBy}
				<Button
					variant="ghost"
					size="sm"
					class="text-muted-foreground"
					disabled={pendingSets.length > 0}
					onclick={() => (substituteOpen = !substituteOpen)}
				>
					<RefreshCwIcon data-icon="inline-start" />{exercise.sets.length
						? 'Switch exercise'
						: exercise.originalName
							? 'Change again'
							: 'Replace'}
				</Button>
			{/if}
			{#if canRemove}
				<Button
					variant="ghost"
					size="sm"
					class="text-destructive"
					disabled={skipSaving}
					onclick={() =>
						withSkipSaving(() => onRemove(exercise.id), 'Could not remove the exercise.')}
				>
					<TrashIcon data-icon="inline-start" />Remove
				</Button>
			{:else if !home && !exercise.continuedBy}
				<Button
					variant="ghost"
					size="sm"
					class="text-muted-foreground"
					onclick={() => (skipOpen = !skipOpen)}
				>
					<SkipForwardIcon data-icon="inline-start" />Skip
				</Button>
			{/if}
		</div>
	{/if}
	{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
</section>
