<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { setLabel, setParts, targetLabel as formatTarget } from '$lib/domain/set-label';
	import { evaluateOverloadCue, type RecentSessionInput } from '$lib/domain/overload-cue';
	import { suggestNextSet } from '$lib/domain/set-flow';
	import { isAssisted } from '$lib/domain/assisted';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import ChartLineIcon from '@lucide/svelte/icons/chart-line';
	import CheckIcon from '@lucide/svelte/icons/check';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import SkipForwardIcon from '@lucide/svelte/icons/skip-forward';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import ExercisePicker from '$lib/components/ExercisePicker.svelte';
	import RecentSessionsCard from '$lib/components/workout/RecentSessionsCard.svelte';
	import SetTrack from '$lib/components/workout/SetTrack.svelte';
	import SetLogger, {
		type EditedSet,
		type SetValues
	} from '$lib/components/workout/SetLogger.svelte';
	import type { SearchableExercise } from '$lib/domain/exercise-search';
	import { Button } from '$lib/components/ui/button';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';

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
		pendingSetIds = [],
		position = null,
		nextLabel,
		alternatives = [],
		supersetWith = [],
		upNextId = null,
		onNext,
		onOpen,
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
			/** Each side logged on its own; missing on older offline copies. */
			unilateral?: boolean;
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
			recentSessions?: RecentSessionInput[];
		};
		/** Part of a home workout, where every exercise is added on the day and none is skipped. */
		home?: boolean;
		bars: { id: string; name: string; weightG: number }[];
		plates: { weightG: number; availableCount: number }[];
		substitutionOptions: SearchableExercise[];
		/** Set IDs saved locally that have not synced to the server yet. */
		pendingSetIds?: string[];
		/** Where this exercise sits in the plan, e.g. 2 of 6. */
		position?: { index: number; total: number } | null;
		/** Where the button after this exercise leads: `Next: Leverage Iso Row`, `Finish workout`. */
		nextLabel: string;
		/** Other unfinished exercises, for when this one's machine is taken. */
		alternatives?: { id: string; name: string }[];
		/** The other exercises of this one's superset. */
		supersetWith?: string[];
		/** The exercise the next button leads to, left out of the alternatives it shows. */
		upNextId?: string | null;
		onNext: () => void;
		/** Opens another exercise of the workout. */
		onOpen?: (sessionExerciseId: string) => void;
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
	let skipOpen = $state(false);
	let skipReason = $state<SkipReason>('other');
	let substituteOpen = $state(false);
	let substituteExerciseId = $state('');
	let substitutionReason = $state('');
	let substituteSaving = $state(false);
	// Carry on past the planned sets once the owner asks to.
	let extraSets = $state(false);
	let overloadApplied = $state(false);

	$effect(() => {
		void exercise.id;
		overloadApplied = false;
	});

	const timed = $derived(exercise.measure === 'duration');
	const assisted = $derived(isAssisted(exercise.loadType));
	const doneCount = $derived(exercise.sets.length);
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
	const canRemove = $derived(exercise.planned === false && exercise.sets.length === 0);
	const loggedSets = $derived(exercise.sets);
	const effectiveRecentSessions = $derived<RecentSessionInput[]>(
		exercise.recentSessions?.length
			? exercise.recentSessions
			: exercise.previousSets.length
				? [
						{
							sessionId: 'prev',
							startedAt: 0,
							name: 'Last time',
							sets: exercise.previousSets
						}
					]
				: []
	);
	const overloadCue = $derived(
		evaluateOverloadCue({
			recentSessions: effectiveRecentSessions,
			target: exercise.target,
			loadType: exercise.loadType,
			measure: exercise.measure ?? 'reps'
		})
	);
	const currentWorkingIndex = $derived(exercise.sets.filter((set) => set.type !== 'warmup').length);
	const baseSuggestion = $derived(
		suggestNextSet(loggedSets, exercise.previousSets, exercise.target)
	);
	const suggestion = $derived(
		overloadApplied && doneCount === 0 && !editing && overloadCue?.trySet
			? {
					weightG: overloadCue.trySet.weightG,
					reps: overloadCue.trySet.reps,
					durationSeconds: overloadCue.trySet.durationSeconds,
					sides: overloadCue.trySet.sides
				}
			: baseSuggestion
	);
	const compact = (set: Parameters<typeof setParts>[0] & { loadType?: string }) => {
		const setAssisted = set.loadType ? isAssisted(set.loadType) : assisted;
		if (set.sides) return setLabel({ ...set, assisted: setAssisted });
		const parts = setParts({ ...set, assisted: setAssisted });
		return parts.load ? `${parts.load} ${parts.amount}` : parts.amount;
	};
	const lastSession = $derived(
		exercise.previousSets.length ? exercise.previousSets.map(compact).join(', ') : null
	);
	const eyebrow = $derived(
		contextLabel ??
			(supersetWith.length
				? `Superset with ${supersetWith.join(' & ')}`
				: position
					? `Exercise ${position.index} of ${position.total}`
					: null)
	);
	const doneSummary = $derived.by(() => {
		const reps = loggedSets.reduce((total, set) => total + (set.reps ?? 0), 0);
		const weights = loggedSets.map((set) => set.displayWeightG ?? 0);
		const topG = Math.max(0, ...weights);
		// With assistance the best set is the one with the least help.
		const leastAssistG = Math.min(...weights);
		return [
			`${doneCount} ${doneCount === 1 ? 'set' : 'sets'}`,
			reps ? `${reps} reps` : null,
			assisted
				? leastAssistG > 0
					? `least assist ${leastAssistG / 1000} kg`
					: null
				: topG
					? `top ${topG / 1000} kg`
					: null
		]
			.filter(Boolean)
			.join(' · ');
	});
	// Machine taken: before the first set, any other exercise can be done first.
	const offerAlternatives = $derived(
		!home && doneCount === 0 && !editing && Boolean(onOpen) && alternatives.length > 0
	);
	const otherThanNext = $derived(alternatives.filter((option) => option.id !== upNextId));
	// Only the latest set can be deleted (works for both synced and locally queued sets).
	const canDeleteEditing = $derived(editing !== null && editing.id === exercise.sets.at(-1)?.id);

	function selectSet(index: number) {
		const set = exercise.sets[index];
		if (!set) return;
		editing = editing?.id === set.id ? null : set;
	}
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

	async function deleteEditing() {
		if (!editing) return;
		await onDelete(editing.id);
		editing = null;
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

{#snippet pickAnother(title: string, options: { id: string; name: string }[])}
	<div class="flex w-full flex-col gap-2 text-left">
		<p class="text-muted-foreground px-1 text-xs font-medium">{title}</p>
		<div class="flex flex-wrap gap-2">
			{#each options as option (option.id)}
				<Button variant="outline" size="sm" class="rounded-full" onclick={() => onOpen?.(option.id)}
					>{option.name}</Button
				>
			{/each}
		</div>
	</div>
{/snippet}

<section class="flex flex-col gap-5">
	<header class="flex flex-col gap-2">
		{#if eyebrow}
			<p class="text-muted-foreground text-xs font-semibold tracking-[0.14em] uppercase">
				{eyebrow}
			</p>
		{/if}
		<h2 class="text-3xl leading-tight font-bold tracking-tight">{exercise.name}</h2>
		{#if exercise.isSkipped === 1}
			<p class="text-muted-foreground text-sm">
				Skipped{exercise.skipReason ? ` · ${exercise.skipReason.replaceAll('_', ' ')}` : ''}
			</p>
		{:else}
			<div class="flex flex-wrap items-center gap-2 text-sm tabular-nums">
				{#if exercise.target}
					<span class="bg-muted/60 rounded-full px-3 py-1 font-semibold">{targetLabel}</span>
				{/if}
				<span class="text-muted-foreground bg-muted/30 rounded-full px-3 py-1"
					>{exercise.restSeconds ?? 90}s rest</span
				>
				<a
					href={`/progress/${exercise.exerciseId}`}
					class="text-muted-foreground hover:text-foreground bg-muted/30 hover:bg-muted/60 inline-flex items-center gap-1 rounded-full px-3 py-1 transition-colors"
				>
					<ChartLineIcon class="size-3.5" />History
				</a>
			</div>
			{#if exercise.target?.cue}
				<p class="text-muted-foreground border-highlight/60 border-l-2 pl-3 text-sm">
					{exercise.target.cue}
				</p>
			{/if}
		{/if}
	</header>

	{#if exercise.isSkipped === 1}
		<div class="flex flex-col gap-3">
			<button
				type="button"
				class="bg-highlight text-highlight-foreground flex h-14 items-center justify-center gap-2 rounded-2xl font-semibold"
				onclick={onNext}>{nextLabel}<ArrowRightIcon class="size-5" /></button
			>
			<Button
				variant="ghost"
				disabled={skipSaving}
				onclick={() =>
					withSkipSaving(
						() => onToggleSkip(exercise.id, false, null),
						'Could not update the exercise.'
					)}
			>
				{#if skipSaving}<Spinner data-icon="inline-start" />{:else}<UndoIcon
						data-icon="inline-start"
					/>{/if}Do it after all
			</Button>
		</div>
	{:else}
		{#if loggedSets.length || setCount !== null}
			<SetTrack
				sets={exercise.sets.map((set) => ({ ...set, pending: pendingSetIds.includes(set.id) }))}
				{setCount}
				{assisted}
				current={!showDone && !exercise.continuedBy && !editing}
				selected={editing ? exercise.sets.findIndex((set) => set.id === editing?.id) : null}
				onSelect={selectSet}
			/>
		{/if}

		{#if exercise.continuedBy}
			<p class="text-muted-foreground text-sm">
				Switched to {exercise.continuedBy} after {doneCount}
				{doneCount === 1 ? 'set' : 'sets'}.
			</p>
			<button
				type="button"
				class="bg-highlight text-highlight-foreground flex h-14 items-center justify-center gap-2 rounded-2xl font-semibold"
				onclick={onNext}>{nextLabel}<ArrowRightIcon class="size-5" /></button
			>
		{:else if showDone}
			<div class="flex flex-col items-center gap-5 pt-2 text-center">
				<div
					class="bg-highlight/15 text-highlight ring-highlight/10 flex size-20 items-center justify-center rounded-full ring-8"
				>
					<CheckIcon class="size-10" strokeWidth={2.75} />
				</div>
				<div class="flex flex-col gap-1">
					<p class="text-2xl font-bold tracking-tight">Exercise done</p>
					<p class="text-muted-foreground text-sm tabular-nums">{doneSummary}</p>
				</div>
				<button
					type="button"
					class="bg-highlight text-highlight-foreground shadow-highlight/20 flex h-16 w-full items-center justify-between gap-3 rounded-2xl px-5 text-left shadow-lg transition-transform active:scale-[0.98]"
					onclick={onNext}
				>
					<span class="flex min-w-0 flex-col">
						<span class="text-[0.68rem] font-semibold tracking-[0.16em] uppercase opacity-70"
							>{nextLabel.startsWith('Next: ') ? 'Up next' : 'Then'}</span
						>
						<span class="truncate text-lg font-semibold">{nextLabel.replace(/^Next: /, '')}</span>
					</span>
					<ArrowRightIcon class="size-6 shrink-0" />
				</button>
				<button
					type="button"
					class="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-sm font-medium"
					onclick={() => (extraSets = true)}><PlusIcon class="size-4" />Do another set</button
				>
				{#if onOpen && otherThanNext.length}
					{@render pickAnother('Or do another one', otherThanNext)}
				{/if}
			</div>
		{:else}
			{#if overloadCue && !editing}
				<RecentSessionsCard
					cue={overloadCue}
					{currentWorkingIndex}
					canApplyTry={doneCount === 0 && overloadCue.trySet !== null}
					{overloadApplied}
					onToggleOverload={() => (overloadApplied = !overloadApplied)}
				/>
			{/if}
			{#key `${doneCount}-${editing?.id ?? ''}-${overloadApplied}`}
				<SetLogger
					id={exercise.id}
					loadType={exercise.loadType}
					{timed}
					unilateral={exercise.unilateral ?? false}
					submitLabel={`Log set ${doneCount + 1}`}
					{suggestion}
					lastSession={overloadCue ? null : lastSession}
					{editing}
					{bars}
					{plates}
					onSubmit={submit}
					onCancelEdit={() => (editing = null)}
					onDelete={canDeleteEditing ? deleteEditing : undefined}
				/>
			{/key}
			{#if !editing && (targetReached || (setCount === null && doneCount > 0))}
				<Button variant="outline" class="h-12 w-full rounded-2xl" onclick={onNext}
					>{nextLabel}<ArrowRightIcon data-icon="inline-end" /></Button
				>
			{/if}
		{/if}
		{#if offerAlternatives}
			{@render pickAnother('Machine taken? Do another one first', alternatives)}
		{/if}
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
		<div class="flex flex-wrap justify-center gap-1 {showDone ? 'hidden' : ''}">
			{#if !exercise.continuedBy}
				<Button
					variant="ghost"
					size="sm"
					class="text-muted-foreground"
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
