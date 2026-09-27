<script lang="ts" module>
	export type SetType =
		'warmup' | 'working' | 'backoff' | 'drop' | 'failure' | 'amrap' | 'technique' | 'other';

	export type SetValues = {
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
	};

	/** A logged set being corrected. */
	export type EditedSet = {
		id: string;
		position: number;
		type: string;
		reps: number | null;
		durationSeconds: number | null;
		bouts?: number[] | null;
		displayWeightG: number | null;
		rir: number | null;
		rpeX10: number | null;
		notes: string | null;
		barId: string | null;
	};
</script>

<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { onDestroy, untrack } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import PlayIcon from '@lucide/svelte/icons/play';
	import SquareIcon from '@lucide/svelte/icons/square';
	import XIcon from '@lucide/svelte/icons/x';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import ValueStepper from './ValueStepper.svelte';
	import { durationInputValue, formatDuration } from '$lib/domain/duration';
	import { parseDecimal } from '$lib/domain/numbers';
	import { calculatePlatesWithInventory } from '$lib/domain/plates';
	import { parseSetEntry, setEntryInputValue } from '$lib/domain/set-entry';
	import { weightStepG, type SetSuggestion } from '$lib/domain/set-flow';

	const REPS_STEP = 1;
	const SECONDS_STEP = 5;

	let {
		id,
		loadType,
		timed,
		heading,
		suggestion,
		lastSession,
		editing = null,
		bars,
		plates,
		onSubmit,
		onCancelEdit
	}: {
		/** Prefix for field ids. */
		id: string;
		loadType: string;
		timed: boolean;
		/** `Set 2 of 3`, or `Correcting set 2`. */
		heading: string;
		suggestion: SetSuggestion;
		/** Last session's sets, e.g. `10 kg × 12 · 10 kg × 11`. */
		lastSession: string | null;
		editing?: EditedSet | null;
		bars: { id: string; name: string; weightG: number }[];
		plates: { weightG: number; availableCount: number }[];
		onSubmit: (values: SetValues) => Promise<void>;
		onCancelEdit: () => void;
	} = $props();

	// The form starts from the set being corrected, or the suggestion; the parent re-creates
	// it (with {#key}) for each new set.
	const initial = untrack(() => {
		const kg = (grams: number | null | undefined) => (grams ? String(grams / 1000) : '');
		if (editing) {
			const bouts = editing.bouts ?? null;
			return {
				weight: kg(editing.displayWeightG),
				reps:
					editing.reps === null ? '' : setEntryInputValue({ total: editing.reps, bouts }, 'reps'),
				duration:
					editing.durationSeconds === null
						? ''
						: setEntryInputValue({ total: editing.durationSeconds, bouts }, 'duration'),
				type: editing.type as SetType,
				rir: editing.rir?.toString() ?? '',
				rpe: editing.rpeX10 === null ? '' : (editing.rpeX10 / 10).toString(),
				notes: editing.notes ?? '',
				barId: editing.barId ?? ''
			};
		}
		return {
			weight: kg(suggestion.weightG),
			reps: suggestion.reps?.toString() ?? '',
			duration: suggestion.durationSeconds ? durationInputValue(suggestion.durationSeconds) : '',
			type: 'working' as SetType,
			rir: '',
			rpe: '',
			notes: '',
			barId: loadType === 'barbell' ? (bars[0]?.id ?? '') : ''
		};
	});

	let weightKg = $state(initial.weight);
	let reps = $state(initial.reps);
	let duration = $state(initial.duration);
	let setType = $state<SetType>(initial.type);
	let rir = $state(initial.rir);
	let rpe = $state(initial.rpe);
	let notes = $state(initial.notes);
	let selectedBarId = $state(initial.barId);
	let moreOpen = $state(false);
	let saving = $state(false);
	let message = $state('');

	// Timed sets and bodyweight exercises are usually unloaded: their weight waits under
	// More options unless there is one to show.
	const weightOptional = $derived(timed || loadType === 'bodyweight');
	const showWeight = $derived(!weightOptional || initial.weight !== '' || moreOpen);
	const plateCalculation = $derived.by(() => {
		if (loadType !== 'barbell' || !selectedBarId || !weightKg) return null;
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

	// Stopwatch for timed sets: start it when the hold begins, stop it to fill in the time.
	let holdStartedAt = $state<number | null>(null);
	let holdNow = $state(0);
	let holdInterval: ReturnType<typeof setInterval> | undefined;
	const holdSeconds = $derived(
		holdStartedAt === null ? 0 : Math.max(0, Math.floor((holdNow - holdStartedAt) / 1000))
	);

	function toggleHold() {
		if (holdStartedAt === null) {
			// A running stopwatch replaces the suggested time rather than adding to it.
			if (duration === initial.duration && !editing) duration = '';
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

	function read(): SetValues | string {
		const entry = parseSetEntry(timed ? duration : reps, timed ? 'duration' : 'reps');
		if (!entry) {
			return timed
				? 'Enter how long the set lasted, like 45, 1:30 or 10+10+10.'
				: 'Enter the reps, like 10, or 5+3+2 if you had to pause.';
		}
		// An empty weight means none.
		const weight = weightKg.trim() === '' ? 0 : parseDecimal(weightKg);
		const displayWeightG = Math.round((weight ?? Number.NaN) * 1000);
		if (!Number.isFinite(displayWeightG) || displayWeightG < 0) return 'Check the weight.';
		if (!weightOptional && weightKg.trim() === '') return 'Enter the weight you used.';
		const parsedRir = parseDecimal(rir);
		const rpeValue = parseDecimal(rpe);
		const rpeX10 = rpeValue === null ? null : Math.round(rpeValue * 10);
		if (parsedRir !== null && (!Number.isInteger(parsedRir) || parsedRir < 0 || parsedRir > 10)) {
			return 'RIR is a whole number from 0 to 10.';
		}
		if (rpeX10 !== null && (rpeX10 < 10 || rpeX10 > 100)) return 'RPE is from 1 to 10.';
		return {
			reps: timed ? null : entry.total,
			durationSeconds: timed ? entry.total : null,
			bouts: entry.bouts,
			displayWeightG,
			type: setType,
			rir: parsedRir,
			rpeX10,
			notes: notes.trim() || null,
			barId: selectedBarId || null,
			platesPerSideG: plateCalculation?.achievable ? plateCalculation.perSide : null
		};
	}

	async function submit() {
		message = '';
		const values = read();
		if (typeof values === 'string') {
			message = values;
			return;
		}
		saving = true;
		try {
			await onSubmit(values);
		} catch (error) {
			message = errorMessage(error, 'Could not save the set.');
		} finally {
			saving = false;
		}
	}
</script>

<form
	class="flex flex-col gap-3"
	onsubmit={(event) => {
		event.preventDefault();
		void submit();
	}}
>
	<div class="flex items-baseline justify-between gap-3">
		<h3 class="text-lg font-semibold tabular-nums">{heading}</h3>
		{#if editing}
			<Button type="button" variant="ghost" size="sm" onclick={onCancelEdit}
				><XIcon data-icon="inline-start" />Cancel</Button
			>
		{/if}
	</div>

	{#if showWeight}
		<ValueStepper
			id={`${id}-weight`}
			label="Weight"
			unit="kg"
			step={weightStepG(loadType) / 1000}
			bind:value={weightKg}
			placeholder={weightOptional ? '0' : '—'}
		/>
		{#if plateCalculation}
			<div class="flex flex-wrap items-center gap-1.5 px-1">
				{#if plateCalculation.achievable}
					<span class="text-muted-foreground mr-1 text-xs">Each side</span>
					{#each plateCalculation.perSide as plate}
						<Badge variant="secondary">{plate / 1000} kg</Badge>
					{:else}
						<Badge variant="secondary">Bar only</Badge>
					{/each}
				{:else}
					<span class="text-destructive text-xs">Not possible with your plates.</span>
				{/if}
			</div>
		{/if}
	{/if}

	{#if timed}
		<ValueStepper
			id={`${id}-duration`}
			label="Seconds"
			step={SECONDS_STEP}
			inputmode="tel"
			bind:value={duration}
			disabled={holdStartedAt !== null}
		/>
		<Button
			type="button"
			variant={holdStartedAt === null ? 'outline' : 'default'}
			class="h-12"
			onclick={toggleHold}
		>
			{#if holdStartedAt === null}
				<PlayIcon data-icon="inline-start" />{parseSetEntry(duration, 'duration') &&
				duration !== initial.duration
					? 'Time another bout'
					: 'Start stopwatch'}
			{:else}
				<SquareIcon data-icon="inline-start" /><span class="tabular-nums"
					>Stop · {formatDuration(holdSeconds)}</span
				>
			{/if}
		</Button>
	{:else}
		<ValueStepper
			id={`${id}-reps`}
			label="Reps"
			step={REPS_STEP}
			inputmode="tel"
			bind:value={reps}
		/>
	{/if}

	{#if lastSession && !editing}
		<p class="text-muted-foreground px-1 text-xs tabular-nums">Last time: {lastSession}</p>
	{/if}

	{#if message}<p class="text-destructive text-sm" role="alert">{message}</p>{/if}

	<Button type="submit" class="h-14 text-lg" disabled={saving || holdStartedAt !== null}>
		{#if saving}<Spinner data-icon="inline-start" />{:else}<CheckIcon
				data-icon="inline-start"
			/>{/if}
		{editing ? 'Save correction' : 'Log set'}
	</Button>

	<Button
		type="button"
		variant="ghost"
		size="sm"
		class="text-muted-foreground self-center"
		aria-expanded={moreOpen}
		onclick={() => (moreOpen = !moreOpen)}
		>More options<ChevronDownIcon
			data-icon="inline-end"
			class={moreOpen ? 'rotate-180 transition-transform' : 'transition-transform'}
		/></Button
	>
	{#if moreOpen}
		<div class="bg-muted/40 border-border flex flex-col gap-3 rounded-xl border p-3">
			<Field.FieldGroup class="grid {timed ? 'grid-cols-2' : 'grid-cols-3'} gap-3">
				<Field.Field>
					<Field.FieldLabel for={`${id}-type`}>Set type</Field.FieldLabel>
					<AppSelect
						id={`${id}-type`}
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
						<Field.FieldLabel for={`${id}-rir`}>RIR</Field.FieldLabel>
						<Input id={`${id}-rir`} bind:value={rir} inputmode="numeric" autocomplete="off" />
					</Field.Field>
				{/if}
				<Field.Field>
					<Field.FieldLabel for={`${id}-rpe`}>RPE</Field.FieldLabel>
					<Input id={`${id}-rpe`} bind:value={rpe} inputmode="decimal" autocomplete="off" />
				</Field.Field>
			</Field.FieldGroup>
			{#if loadType === 'barbell'}
				<Field.Field>
					<Field.FieldLabel for={`${id}-bar`}>Bar</Field.FieldLabel>
					<AppSelect
						id={`${id}-bar`}
						bind:value={selectedBarId}
						options={[
							{ value: '', label: 'No bar snapshot' },
							...bars.map((bar) => ({
								value: bar.id,
								label: `${bar.name} · ${bar.weightG / 1000} kg`
							}))
						]}
					/>
				</Field.Field>
			{/if}
			<Field.Field>
				<Field.FieldLabel for={`${id}-notes`}>Set note</Field.FieldLabel>
				<Input
					id={`${id}-notes`}
					bind:value={notes}
					maxlength={500}
					placeholder="Optional cue or pain note"
				/>
			</Field.Field>
			<p class="text-muted-foreground text-xs">
				Had to pause mid-set? Type {timed ? '10+10+10' : '5+3+2'} and each part is saved.
			</p>
		</div>
	{/if}
</form>
