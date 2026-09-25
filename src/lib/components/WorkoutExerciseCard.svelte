<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { onDestroy } from 'svelte';
	import { durationInputValue, formatDuration } from '$lib/domain/duration';
	import { parseSetEntry, setEntryInputValue } from '$lib/domain/set-entry';
	import { parseDecimal } from '$lib/domain/numbers';
	import { setLabel, targetLabel as formatTarget } from '$lib/domain/set-label';
	import CheckIcon from '@lucide/svelte/icons/check';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import HistoryIcon from '@lucide/svelte/icons/history';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PlayIcon from '@lucide/svelte/icons/play';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import SkipForwardIcon from '@lucide/svelte/icons/skip-forward';
	import SquareIcon from '@lucide/svelte/icons/square';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import XIcon from '@lucide/svelte/icons/x';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import ExercisePicker from '$lib/components/ExercisePicker.svelte';
	import type { SearchableExercise } from '$lib/domain/exercise-search';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import type { QueuedWorkoutSet } from '$lib/client/offline/workoutQueue';
	import { calculatePlatesWithInventory } from '$lib/domain/plates';

	type SetType =
		'warmup' | 'working' | 'backoff' | 'drop' | 'failure' | 'amrap' | 'technique' | 'other';
	type SkipReason =
		'pain' | 'equipment_unavailable' | 'time' | 'coach_instruction' | 'fatigue' | 'other';
	type WorkoutSet = {
		id: string;
		position: number;
		type: string;
		reps: number | null;
		durationSeconds: number | null;
		/** Missing on workouts saved offline before broken sets existed. */
		bouts?: number[] | null;
		displayWeightG: number | null;
		rir: number | null;
		rpeX10: number | null;
		notes: string | null;
		barId: string | null;
		plateConfigurationJson: string | null;
	};

	let {
		onRemove,
		exercise,
		home = false,
		bars,
		plates,
		substitutionOptions,
		pendingSets,
		onLog,
		onUpdate,
		onDelete,
		onSubstitute,
		onRest,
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
		onLog: (input: {
			sessionExerciseId: string;
			reps: number | null;
			durationSeconds: number | null;
			bouts: number[] | null;
			displayWeightG: number;
			type: SetType;
			rir: number | null;
			rpeX10: number | null;
			notes: string | null;
			barId: string | null;
			platesPerSideG: number[] | null;
		}) => Promise<void>;
		onUpdate: (input: {
			id: string;
			reps: number | null;
			durationSeconds: number | null;
			bouts: number[] | null;
			displayWeightG: number;
			type: SetType;
			rir: number | null;
			rpeX10: number | null;
			notes: string | null;
			barId: string | null;
			platesPerSideG: number[] | null;
		}) => Promise<void>;
		onDelete: (id: string) => Promise<void>;
		onSubstitute: (
			sessionExerciseId: string,
			exerciseId: string,
			reason: string | null
		) => Promise<void>;
		onRest: (seconds: number) => void;
		onToggleSkip: (
			sessionExerciseId: string,
			skipped: boolean,
			reason: SkipReason | null
		) => Promise<void>;
		/** Removes an exercise added on the day by mistake. */
		onRemove: (sessionExerciseId: string) => Promise<void>;
	} = $props();
	let reps = $state('');
	let duration = $state('');
	let weightKg = $state('');
	let setType = $state<SetType>('working');
	let rir = $state('');
	let rpe = $state('');
	let notes = $state('');
	let saving = $state(false);
	let message = $state('');
	let skipSaving = $state(false);
	let editingId = $state<string | null>(null);
	let deletingId = $state<string | null>(null);
	let skipOpen = $state(false);
	let skipReason = $state<SkipReason>('other');
	let substituteOpen = $state(false);
	let substituteExerciseId = $state('');
	let substitutionReason = $state('');
	let substituteSaving = $state(false);
	const timed = $derived(exercise.measure === 'duration');
	// Timed sets and bodyweight exercises are often unloaded, so the weight may be left empty.
	const weightOptional = $derived(timed || exercise.loadType === 'bodyweight');
	const targetLabel = $derived.by(() => {
		const target = exercise.target;
		if (!target) return '';
		const amount = formatTarget({ ...target, durationSeconds: target.durationSeconds ?? null });
		return `${amount}${target.targetRir !== null ? ` · RIR ${target.targetRir}` : ''}`;
	});

	// Stopwatch for timed sets: start it when the hold begins, stop it to fill in the time.
	let holdStartedAt = $state<number | null>(null);
	let holdNow = $state(0);
	let holdInterval: ReturnType<typeof setInterval> | undefined;
	const holdSeconds = $derived(
		holdStartedAt === null ? 0 : Math.max(0, Math.floor((holdNow - holdStartedAt) / 1000))
	);

	function toggleHold() {
		if (holdStartedAt === null) {
			holdStartedAt = holdNow = Date.now();
			holdInterval = setInterval(() => (holdNow = Date.now()), 250);
			return;
		}
		clearInterval(holdInterval);
		const bout = durationInputValue(Math.max(1, Math.round((Date.now() - holdStartedAt) / 1000)));
		// Stopping again after a rest adds a bout: a 30 s hang done as 10+12+8.
		duration = parseSetEntry(duration, 'duration') ? `${duration.trim()}+${bout}` : bout;
		holdStartedAt = null;
	}

	onDestroy(() => clearInterval(holdInterval));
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
	const progressLabel = $derived.by(() => {
		const done = exercise.sets.length;
		if (exercise.continuedBy) {
			return `Switched to ${exercise.continuedBy} after ${done} ${done === 1 ? 'set' : 'sets'}`;
		}
		if (exercise.target) return `${done} of ${exercise.target.setCount} sets done`;
		return `${done} ${done === 1 ? 'set' : 'sets'} done · ${exercise.restSeconds ?? 90}s rest`;
	});
	// Alternatives that train the same primary muscle come first when the list opens.
	const replacementOptions = $derived.by(() => {
		const current = substitutionOptions.find((option) => option.id === exercise.exerciseId);
		const targets = new Set(current?.primaryMuscles ?? []);
		const others = substitutionOptions.filter((option) => option.id !== exercise.exerciseId);
		const trainsTarget = (option: SearchableExercise) =>
			option.primaryMuscles?.some((muscle) => targets.has(muscle)) ?? false;
		return [...others.filter(trainsTarget), ...others.filter((option) => !trainsTarget(option))];
	});
	let selectedBarId = $state('');
	const plateCalculation = $derived.by(() => {
		if (exercise.loadType !== 'barbell' || !selectedBarId || !weightKg) return null;
		const bar = bars.find((item) => item.id === selectedBarId);
		const targetG = Math.round((parseDecimal(weightKg) ?? Number.NaN) * 1000);
		if (!bar || !Number.isFinite(targetG)) return null;
		return calculatePlatesWithInventory(
			targetG,
			bar.weightG,
			plates.map((plate) => ({
				weightG: plate.weightG,
				availablePairs: Math.floor(plate.availableCount / 2)
			}))
		);
	});

	$effect(() => {
		if (exercise.loadType === 'barbell' && !selectedBarId && bars[0]) {
			selectedBarId = bars[0].id;
		}
	});

	function clearForm() {
		reps = '';
		duration = '';
		weightKg = '';
		setType = 'working';
		rir = '';
		rpe = '';
		notes = '';
		editingId = null;
	}

	function edit(set: WorkoutSet) {
		editingId = set.id;
		const bouts = set.bouts ?? null;
		reps = set.reps === null ? '' : setEntryInputValue({ total: set.reps, bouts }, 'reps');
		duration =
			set.durationSeconds === null
				? ''
				: setEntryInputValue({ total: set.durationSeconds, bouts }, 'duration');
		weightKg = ((set.displayWeightG ?? 0) / 1000).toString();
		setType = set.type as SetType;
		rir = set.rir?.toString() ?? '';
		rpe = set.rpeX10 === null ? '' : (set.rpeX10 / 10).toString();
		notes = set.notes ?? '';
		selectedBarId = set.barId ?? '';
		message = '';
	}

	async function remove(id: string) {
		deletingId = id;
		message = '';
		try {
			await onDelete(id);
			if (editingId === id) clearForm();
		} catch (error) {
			message = errorMessage(error, 'Could not remove the set.');
		} finally {
			deletingId = null;
		}
	}

	async function toggleSkip() {
		skipSaving = true;
		message = '';
		try {
			await onToggleSkip(exercise.id, exercise.isSkipped !== 1, null);
		} catch (error) {
			message = errorMessage(error, 'Could not update the exercise.');
		} finally {
			skipSaving = false;
		}
	}

	async function removeExercise() {
		skipSaving = true;
		message = '';
		try {
			await onRemove(exercise.id);
		} catch (error) {
			message = errorMessage(error, 'Could not remove the exercise.');
		} finally {
			skipSaving = false;
		}
	}

	async function confirmSkip() {
		skipSaving = true;
		message = '';
		try {
			await onToggleSkip(exercise.id, true, skipReason);
			skipOpen = false;
		} catch (error) {
			message = errorMessage(error, 'Could not skip the exercise.');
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

	async function save() {
		message = '';
		const entry = parseSetEntry(timed ? duration : reps, timed ? 'duration' : 'reps');
		// An empty optional weight means none.
		const weight =
			weightOptional && String(weightKg ?? '').trim() === '' ? 0 : parseDecimal(weightKg);
		const displayWeightG = Math.round((weight ?? Number.NaN) * 1000);
		const parsedRir = parseDecimal(rir);
		const rpeValue = parseDecimal(rpe);
		const parsedRpeX10 = rpeValue === null ? null : Math.round(rpeValue * 10);
		if (!entry) {
			message = timed
				? 'Enter how long the set lasted, like 45, 1:30 or 10+10+10.'
				: 'Enter the reps, like 10, or 5+3+2 if you had to pause.';
			return;
		}
		if (
			!Number.isFinite(displayWeightG) ||
			displayWeightG < 0 ||
			(parsedRir !== null && (!Number.isInteger(parsedRir) || parsedRir < 0 || parsedRir > 10)) ||
			(parsedRpeX10 !== null &&
				(!Number.isInteger(parsedRpeX10) || parsedRpeX10 < 10 || parsedRpeX10 > 100))
		) {
			message = 'Check the reps, weight, RIR, and RPE values.';
			return;
		}
		saving = true;
		try {
			const values = {
				reps: timed ? null : entry.total,
				durationSeconds: timed ? entry.total : null,
				bouts: entry.bouts,
				displayWeightG,
				type: setType,
				rir: parsedRir,
				rpeX10: parsedRpeX10,
				notes: notes.trim() || null,
				barId: selectedBarId || null,
				platesPerSideG: plateCalculation?.achievable ? plateCalculation.perSide : null
			};
			if (editingId) {
				await onUpdate({ id: editingId, ...values });
				message = 'Set corrected.';
			} else {
				await onLog({ sessionExerciseId: exercise.id, ...values });
				onRest(exercise.restSeconds ?? 90);
			}
			clearForm();
		} catch (error) {
			message = errorMessage(error, 'Could not save set.');
		} finally {
			saving = false;
		}
	}
</script>

<Card.Root size="sm">
	<Card.Header>
		<div class="flex items-center gap-3">
			<div
				class="bg-secondary text-secondary-foreground flex size-9 items-center justify-center rounded-xl"
			>
				<DumbbellIcon />
			</div>
			<Card.Title class="text-base">{exercise.name}</Card.Title>
		</div>
		<Card.Description>
			{#if exercise.isSkipped === 1}
				Skipped{exercise.skipReason ? ` · ${exercise.skipReason.replaceAll('_', ' ')}` : ''}
			{:else}
				{contextLabel ? `${contextLabel} · ${progressLabel}` : progressLabel}
			{/if}
		</Card.Description>
		{#if exercise.target && exercise.isSkipped !== 1}
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
				<span class="font-semibold tabular-nums">Target {targetLabel}</span>
				<span class="text-muted-foreground tabular-nums">{exercise.restSeconds ?? 90}s rest</span>
			</div>
			{#if exercise.target.cue}
				<p class="text-muted-foreground border-primary/50 border-l-2 pl-2 text-sm">
					{exercise.target.cue}
				</p>
			{/if}
		{/if}
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#if exercise.isSkipped === 1}
			<Button class="w-full" variant="outline" disabled={skipSaving} onclick={toggleSkip}>
				{#if skipSaving}<Spinner data-icon="inline-start" />{:else}<UndoIcon
						data-icon="inline-start"
					/>{/if}Return to workout
			</Button>
		{:else}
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
			{#if exercise.previousSets.length}
				<div class="bg-muted/50 flex flex-col gap-2 rounded-md p-3">
					<div class="text-muted-foreground flex items-center gap-2 text-xs font-medium">
						<HistoryIcon />LAST SESSION
					</div>
					<div class="flex flex-wrap gap-2">
						{#each exercise.previousSets as set}
							<Badge variant="secondary">{setLabel(set)}</Badge>
						{/each}
					</div>
				</div>
			{/if}
			{#if exercise.sets.length}
				<div class="flex flex-col gap-1">
					{#each exercise.sets as set, index}
						<div
							class="hover:bg-muted/50 flex min-h-8 items-center justify-between gap-2 rounded-md px-2 transition-colors"
						>
							<span class="text-muted-foreground text-xs"
								><span class="capitalize">{set.type}</span>
								{set.position + 1}: {set.durationSeconds !== null
									? setLabel(set)
									: `${set.bouts?.join('+') ?? set.reps} reps${set.displayWeightG ? ` · ${(set.displayWeightG / 1000).toFixed(1)} kg` : ''}`}{set.rir !==
								null
									? ` · ${set.rir} RIR`
									: ''}</span
							>
							<div class="flex items-center">
								<Button
									variant="ghost"
									size="icon-xs"
									aria-label={`Edit set ${set.position + 1}`}
									onclick={() => edit(set)}><PencilIcon /></Button
								>
								{#if index === exercise.sets.length - 1}
									<Button
										variant="ghost"
										size="icon-xs"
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
				</div>
			{/if}
			{#if pendingSets.length}
				<div class="border-border/70 flex flex-col gap-2 rounded-md border border-dashed p-3">
					<div class="flex items-center justify-between gap-3">
						<span class="text-muted-foreground text-xs font-medium">SAVED ON THIS DEVICE</span>
						<Badge variant="outline">Waiting to sync</Badge>
					</div>
					{#each pendingSets as set}
						<div class="text-muted-foreground flex items-center justify-between gap-3 text-xs">
							<span class="capitalize">{set.type}</span>
							<span class="tabular-nums"
								>{set.durationSeconds
									? setLabel({ ...set, durationSeconds: set.durationSeconds })
									: `${set.bouts?.join('+') ?? set.reps} reps${set.displayWeightG ? ` · ${(set.displayWeightG / 1000).toFixed(1)} kg` : ''}`}</span
							>
						</div>
					{/each}
				</div>
			{/if}
			<Field.FieldGroup class="grid grid-cols-2 gap-3">
				{#if timed}
					<Field.Field>
						<Field.FieldLabel for={`${exercise.id}-duration`}>Time</Field.FieldLabel>
						<div class="flex gap-1.5">
							<Input
								id={`${exercise.id}-duration`}
								bind:value={duration}
								inputmode="tel"
								autocomplete="off"
								placeholder="45 or 10+10+10"
								disabled={holdStartedAt !== null}
							/>
							<Button
								type="button"
								size="icon"
								variant={holdStartedAt === null ? 'outline' : 'default'}
								class="shrink-0"
								aria-label={holdStartedAt === null ? 'Start stopwatch' : 'Stop stopwatch'}
								onclick={toggleHold}
								>{#if holdStartedAt === null}<PlayIcon />{:else}<SquareIcon />{/if}</Button
							>
						</div>
					</Field.Field>
				{:else}
					<Field.Field>
						<Field.FieldLabel for={`${exercise.id}-reps`}>Reps</Field.FieldLabel>
						<Input
							id={`${exercise.id}-reps`}
							bind:value={reps}
							inputmode="tel"
							autocomplete="off"
							placeholder="10 or 5+3+2"
						/>
					</Field.Field>
				{/if}
				<Field.Field>
					<Field.FieldLabel for={`${exercise.id}-weight`}
						>Weight kg{#if weightOptional}
							<span class="text-muted-foreground">optional</span>{/if}</Field.FieldLabel
					>
					<Input
						id={`${exercise.id}-weight`}
						bind:value={weightKg}
						inputmode="decimal"
						min="0"
						type="number"
						placeholder={weightOptional ? '—' : undefined}
					/>
				</Field.Field>
			</Field.FieldGroup>
			{#if holdStartedAt !== null}
				<div
					class="border-primary/40 bg-primary/10 flex items-center justify-between rounded-xl border px-3 py-2"
					aria-live="polite"
				>
					<span class="text-primary text-2xl font-semibold tabular-nums"
						>{formatDuration(holdSeconds)}</span
					>
					<span class="text-muted-foreground text-xs"
						>{parseSetEntry(duration, 'duration')
							? 'Adding a bout to this set'
							: 'Tap stop when the set ends'}</span
					>
				</div>
			{/if}
			{#if exercise.loadType === 'barbell'}
				<div class="bg-muted/40 border-border flex flex-col gap-3 rounded-xl border p-3">
					<Field.Field>
						<Field.FieldLabel for={`${exercise.id}-bar`}>Bar</Field.FieldLabel>
						<AppSelect
							id={`${exercise.id}-bar`}
							bind:value={selectedBarId}
							options={[
								{ value: '', label: 'No bar snapshot' },
								...bars.map((bar) => ({
									value: bar.id,
									label: `${bar.name} · ${(bar.weightG / 1000).toFixed(1)} kg`
								}))
							]}
						/>
					</Field.Field>
					{#if plateCalculation}
						{#if plateCalculation.achievable}
							<div class="flex flex-wrap items-center gap-1.5">
								<span class="text-muted-foreground mr-1 text-xs">Each side</span>
								{#each plateCalculation.perSide as plate}
									<Badge variant="secondary">{(plate / 1000).toFixed(2)} kg</Badge>
								{:else}
									<Badge variant="secondary">Bar only</Badge>
								{/each}
							</div>
						{:else}
							<p class="text-destructive text-xs">
								That total is not possible with your plate inventory.
							</p>
						{/if}
					{/if}
				</div>
			{/if}
			<Field.FieldGroup class="grid {timed ? 'grid-cols-2' : 'grid-cols-3'} gap-3">
				<Field.Field>
					<Field.FieldLabel for={`${exercise.id}-type`}>Set type</Field.FieldLabel>
					<AppSelect
						id={`${exercise.id}-type`}
						bind:value={setType}
						options={[
							{ value: 'working', label: 'Working' },
							{ value: 'warmup', label: 'Warm-up' },
							{ value: 'backoff', label: 'Back-off' },
							{ value: 'drop', label: 'Drop' },
							{ value: 'failure', label: 'Failure' },
							{ value: 'amrap', label: 'AMRAP' }
						]}
					/>
				</Field.Field>
				{#if !timed}
					<Field.Field>
						<Field.FieldLabel for={`${exercise.id}-rir`}>RIR</Field.FieldLabel>
						<Input
							id={`${exercise.id}-rir`}
							bind:value={rir}
							inputmode="numeric"
							min="0"
							max="10"
							type="number"
						/>
					</Field.Field>
				{/if}
				<Field.Field>
					<Field.FieldLabel for={`${exercise.id}-rpe`}>RPE</Field.FieldLabel>
					<Input
						id={`${exercise.id}-rpe`}
						bind:value={rpe}
						inputmode="decimal"
						min="1"
						max="10"
						step="0.5"
						type="number"
					/>
				</Field.Field>
			</Field.FieldGroup>
			<Field.Field>
				<Field.FieldLabel for={`${exercise.id}-notes`}>Set note</Field.FieldLabel>
				<Input
					id={`${exercise.id}-notes`}
					bind:value={notes}
					maxlength={500}
					placeholder="Optional cue or pain note"
				/>
			</Field.Field>
			{#if editingId}
				<div class="bg-muted/50 flex items-center justify-between rounded-md px-3 py-2">
					<span class="text-sm font-medium">Correcting logged set</span>
					<Button variant="ghost" size="sm" onclick={clearForm}
						><XIcon data-icon="inline-start" />Cancel</Button
					>
				</div>
			{/if}
			<Button class="w-full" disabled={saving} onclick={save}>
				{#if saving}<Spinner data-icon="inline-start" />{/if}<CheckIcon
					data-icon="inline-start"
				/>{editingId ? 'Save correction' : 'Log set'}
			</Button>
			<div class="grid {canRemove || !home ? 'grid-cols-2' : 'grid-cols-1'} gap-2">
				<Button
					variant="outline"
					disabled={pendingSets.length > 0 || Boolean(exercise.continuedBy)}
					onclick={() => (substituteOpen = !substituteOpen)}
				>
					<RefreshCwIcon data-icon="inline-start" />{exercise.sets.length
						? 'Switch exercise'
						: exercise.originalName
							? 'Change again'
							: 'Replace'}
				</Button>
				{#if canRemove}
					<Button
						variant="outline"
						class="text-destructive"
						disabled={skipSaving}
						onclick={removeExercise}
					>
						<TrashIcon data-icon="inline-start" />Remove
					</Button>
				{:else if !home}
					<Button variant="outline" onclick={() => (skipOpen = !skipOpen)}>
						<SkipForwardIcon data-icon="inline-start" />Skip
					</Button>
				{/if}
			</div>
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
					<Button variant="destructive" disabled={skipSaving} onclick={confirmSkip}>
						{#if skipSaving}<Spinner data-icon="inline-start" />{/if}Confirm skip
					</Button>
				</div>
			{/if}
		{/if}
		{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
	</Card.Content>
</Card.Root>
