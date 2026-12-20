<script lang="ts" module>
	import type { LoadType } from '$lib/domain/offline-workout';
	import type { SetSides } from '$lib/domain/sides';

	export type SetType =
		'warmup' | 'working' | 'backoff' | 'drop' | 'failure' | 'amrap' | 'technique' | 'other';

	export type SetValues = {
		reps: number | null;
		durationSeconds: number | null;
		bouts: number[] | null;
		displayWeightG: number;
		type: SetType;
		loadType?: LoadType;
		rir: number | null;
		rpeX10: number | null;
		notes: string | null;
		barId: string | null;
		platesPerSideG: number[] | null;
		/** Each side's weight and amount when done one side at a time; the totals then hold the stronger side. */
		sides: SetSides | null;
	};

	/** A logged set being corrected. */
	export type EditedSet = {
		id: string;
		position: number;
		type: string;
		loadType?: string;
		reps: number | null;
		durationSeconds: number | null;
		bouts?: number[] | null;
		displayWeightG: number | null;
		rir: number | null;
		rpeX10: number | null;
		notes: string | null;
		barId: string | null;
		sides?: SetSides | null;
	};
</script>

<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { onDestroy, untrack } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import PlayIcon from '@lucide/svelte/icons/play';
	import SquareIcon from '@lucide/svelte/icons/square';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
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
	import { isAssisted } from '$lib/domain/assisted';
	import { LOAD_TYPES } from '$lib/domain/exercise-labels';
	import { parseSetEntry, setEntryInputValue } from '$lib/domain/set-entry';
	import { SIDE_LABEL, SIDE_ORDER, strongerSide, type SideName } from '$lib/domain/sides';
	import { Switch } from '$lib/components/ui/switch';
	import { weightStepG, type SetSuggestion } from '$lib/domain/set-flow';

	type WeightMode = 'bodyweight' | 'weighted' | 'assisted';

	const BODYWEIGHT_FLEXIBLE_TYPES = new Set([
		'bodyweight',
		'bodyweight_plus_weight',
		'bodyweight_assisted',
		'other'
	]);
	const WEIGHT_MODES: { value: WeightMode; label: string }[] = [
		{ value: 'bodyweight', label: 'Bodyweight' },
		{ value: 'weighted', label: '+ Weight' },
		{ value: 'assisted', label: '− Assisted' }
	];

	const REPS_STEP = 1;
	const SECONDS_STEP = 5;

	let {
		id,
		loadType,
		timed,
		unilateral = false,
		submitLabel = 'Log set',
		suggestion,
		lastSession,
		editing = null,
		bars,
		plates,
		onSubmit,
		onCancelEdit,
		onDelete
	}: {
		/** Prefix for field ids. */
		id: string;
		loadType: string;
		timed: boolean;
		/** Done one side at a time (a concentration curl): each side starts with its own weight and amount. */
		unilateral?: boolean;
		/** `Log set 3`; corrections always say `Save correction`. */
		submitLabel?: string;
		suggestion: SetSuggestion;
		/** Last session's sets, e.g. `10 kg × 12 · 10 kg × 11`. */
		lastSession: string | null;
		editing?: EditedSet | null;
		bars: { id: string; name: string; weightG: number }[];
		plates: { weightG: number; availableCount: number }[];
		onSubmit: (values: SetValues) => Promise<void>;
		onCancelEdit: () => void;
		/** Deletes the set being corrected; missing when it cannot be deleted. */
		onDelete?: () => Promise<void>;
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
				barId: editing.barId ?? '',
				sides: editing.sides ?? null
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
			barId: loadType === 'barbell' ? (bars[0]?.id ?? '') : '',
			sides: suggestion.sides
		};
	});
	const kgText = (grams: number) => (grams ? String(grams / 1000) : '');
	const amountText = (side: { reps: number | null; durationSeconds: number | null } | undefined) =>
		timed
			? side?.durationSeconds
				? durationInputValue(side.durationSeconds)
				: ''
			: (side?.reps?.toString() ?? '');

	function modeForLoadType(lt: string, hasWeight: boolean): WeightMode {
		if (isAssisted(lt)) return 'assisted';
		if (lt === 'bodyweight_plus_weight') return 'weighted';
		if (lt === 'bodyweight' || lt === 'other') return hasWeight ? 'weighted' : 'bodyweight';
		if (timed && !hasWeight) return 'bodyweight';
		return 'weighted';
	}

	let activeLoadType = $state(untrack(() => editing?.loadType ?? loadType));
	let weightKg = $state(initial.weight);
	let reps = $state(initial.reps);
	let duration = $state(initial.duration);
	let setType = $state<SetType>(initial.type);
	let rir = $state(initial.rir);
	let rpe = $state(initial.rpe);
	let notes = $state(initial.notes);
	let selectedBarId = $state(initial.barId);
	// Each side on its own: a correction keeps how the set was logged.
	let oneSided = $state(
		untrack(() => (editing ? Boolean(initial.sides) : Boolean(initial.sides) || unilateral))
	);
	// Each side starts from its own last values, or from the shared ones.
	let sideValues = $state(
		untrack(
			() =>
				Object.fromEntries(
					SIDE_ORDER.map((side) => [
						side,
						{
							weight: initial.sides ? kgText(initial.sides[side].weightG) : initial.weight,
							amount: initial.sides
								? amountText(initial.sides[side])
								: timed
									? initial.duration
									: initial.reps
						}
					])
				) as Record<SideName, { weight: string; amount: string }>
		)
	);
	const initialHasWeight = untrack(
		() =>
			initial.weight !== '' ||
			Boolean(initial.sides && SIDE_ORDER.some((side) => initial.sides![side].weightG > 0))
	);
	let weightMode = $state<WeightMode>(
		untrack(() => modeForLoadType(activeLoadType, initialHasWeight))
	);
	let moreOpen = $state(false);
	let saving = $state(false);
	let deleting = $state(false);
	let message = $state('');

	const flexibleWeight = $derived(timed || BODYWEIGHT_FLEXIBLE_TYPES.has(activeLoadType));
	// Bodyweight mode hides the weight input and logs 0 kg; weighted and assisted ask for the load.
	const weightOptional = $derived(flexibleWeight && weightMode === 'bodyweight');
	// Assisted machines log the weight that helps: less of it is the harder set.
	const assisted = $derived(weightMode === 'assisted' || isAssisted(activeLoadType));
	const showWeight = $derived(flexibleWeight ? weightMode !== 'bodyweight' : true);
	const plateCalculation = $derived.by(() => {
		if (oneSided || activeLoadType !== 'barbell' || !selectedBarId || !weightKg) return null;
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

	function selectWeightMode(next: WeightMode) {
		weightMode = next;
		message = '';
		if (next === 'bodyweight') {
			activeLoadType = 'bodyweight';
			weightKg = '';
			for (const side of SIDE_ORDER) sideValues[side].weight = '';
		} else if (next === 'weighted') {
			if (BODYWEIGHT_FLEXIBLE_TYPES.has(activeLoadType)) {
				activeLoadType = 'bodyweight_plus_weight';
			}
		} else {
			activeLoadType = 'bodyweight_assisted';
		}
	}

	function setActiveLoadType(next: string) {
		activeLoadType = next;
		message = '';
		const hasWeight =
			weightKg.trim() !== '' ||
			(oneSided && SIDE_ORDER.some((side) => sideValues[side].weight.trim() !== ''));
		weightMode = modeForLoadType(next, hasWeight);
		if (next === 'barbell' && !selectedBarId && bars[0]) {
			selectedBarId = bars[0].id;
		}
	}

	/** Switches between one entry for the set and one per side, carrying the values across. */
	function setOneSided(value: boolean) {
		if (value === oneSided) return;
		if (value) {
			for (const side of SIDE_ORDER) {
				sideValues[side] = { weight: weightKg, amount: timed ? duration : reps };
			}
		} else {
			weightKg = sideValues.right.weight;
			if (timed) duration = sideValues.right.amount;
			else reps = sideValues.right.amount;
		}
		oneSided = value;
	}

	/** Set type, effort and note, shared by both ways of logging. */
	function readDetails() {
		const parsedRir = parseDecimal(rir);
		const rpeValue = parseDecimal(rpe);
		const rpeX10 = rpeValue === null ? null : Math.round(rpeValue * 10);
		if (parsedRir !== null && (!Number.isInteger(parsedRir) || parsedRir < 0 || parsedRir > 10)) {
			return 'RIR is a whole number from 0 to 10.';
		}
		if (rpeX10 !== null && (rpeX10 < 10 || rpeX10 > 100)) return 'RPE is from 1 to 10.';
		return { type: setType, rir: parsedRir, rpeX10, notes: notes.trim() || null };
	}

	function readSides(): SetSides | string {
		const sides: Partial<SetSides> = {};
		for (const side of SIDE_ORDER) {
			const values = sideValues[side];
			const entry = parseSetEntry(values.amount, timed ? 'duration' : 'reps');
			if (!entry) {
				return timed
					? `Enter how long the ${side} side lasted, like 45 or 1:30.`
					: `Enter the reps for the ${side} side.`;
			}
			const weight = values.weight.trim() === '' ? 0 : parseDecimal(values.weight);
			const weightG = Math.round((weight ?? Number.NaN) * 1000);
			if (!Number.isFinite(weightG) || weightG < 0) return `Check the ${side} weight.`;
			if (!weightOptional && values.weight.trim() === '') {
				return assisted
					? `Enter the assistance for the ${side} side, or 0 for none.`
					: `Enter the weight for the ${side} side.`;
			}
			sides[side] = {
				weightG,
				reps: timed ? null : entry.total,
				durationSeconds: timed ? entry.total : null
			};
		}
		return sides as SetSides;
	}

	function read(): SetValues | string {
		const details = readDetails();
		if (typeof details === 'string') return details;
		if (oneSided) {
			const sides = readSides();
			if (typeof sides === 'string') return sides;
			// The stronger side stands in for the set wherever a single number is needed.
			const stronger = sides[strongerSide(sides, assisted)];
			return {
				...details,
				loadType: activeLoadType as LoadType,
				reps: timed ? null : stronger.reps,
				durationSeconds: timed ? stronger.durationSeconds : null,
				bouts: null,
				displayWeightG: stronger.weightG,
				barId: null,
				platesPerSideG: null,
				sides
			};
		}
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
		if (!weightOptional && weightKg.trim() === '') {
			return assisted
				? 'Enter the assistance you used, or 0 for none.'
				: 'Enter the weight you used.';
		}
		return {
			...details,
			loadType: activeLoadType as LoadType,
			reps: timed ? null : entry.total,
			durationSeconds: timed ? entry.total : null,
			bouts: entry.bouts,
			displayWeightG,
			barId: selectedBarId || null,
			platesPerSideG: plateCalculation?.achievable ? plateCalculation.perSide : null,
			sides: null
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

	async function remove() {
		if (!onDelete) return;
		deleting = true;
		message = '';
		try {
			await onDelete();
		} catch (error) {
			message = errorMessage(error, 'Could not delete the set.');
		} finally {
			deleting = false;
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
	{#if editing}
		<div class="bg-muted/60 flex items-center justify-between gap-2 rounded-2xl py-1.5 pr-1.5 pl-4">
			<span class="text-sm font-medium">Editing set {editing.position + 1}</span>
			<div class="flex items-center gap-1">
				{#if onDelete}
					<Button
						type="button"
						variant="ghost"
						size="sm"
						class="text-destructive"
						disabled={deleting}
						onclick={remove}
						>{#if deleting}<Spinner data-icon="inline-start" />{:else}<TrashIcon
								data-icon="inline-start"
							/>{/if}Delete</Button
					>
				{/if}
				<Button type="button" variant="ghost" size="sm" onclick={onCancelEdit}
					><XIcon data-icon="inline-start" />Cancel</Button
				>
			</div>
		</div>
	{/if}

	{#if flexibleWeight}
		<div
			class="bg-muted/60 grid grid-cols-3 gap-1 rounded-2xl p-1"
			role="group"
			aria-label="Weight mode"
		>
			{#each WEIGHT_MODES as option (option.value)}
				<button
					type="button"
					aria-pressed={weightMode === option.value}
					class="rounded-xl px-2 py-2 text-xs font-semibold transition-colors {weightMode ===
					option.value
						? 'bg-background text-foreground shadow-sm'
						: 'text-muted-foreground hover:text-foreground'}"
					onclick={() => selectWeightMode(option.value)}
				>
					{option.label}
				</button>
			{/each}
		</div>
		{#if weightMode === 'assisted'}
			<p class="text-muted-foreground -mt-1.5 text-center text-xs">
				Counterweight or band helping lift you — less kg means stronger.
			</p>
		{/if}
	{/if}

	{#if oneSided}
		{#each SIDE_ORDER as side (side)}
			<div role="group" aria-label={SIDE_LABEL[side]}>
				<div class="grid {showWeight ? 'grid-cols-2' : 'grid-cols-1'} gap-3">
					{#if showWeight}
						<ValueStepper
							id={`${id}-${side}-weight`}
							label={`${SIDE_LABEL[side]} ${assisted ? 'assist' : 'weight'}`}
							unit="kg"
							step={weightStepG(activeLoadType) / 1000}
							bind:value={sideValues[side].weight}
							placeholder={weightOptional ? '0' : '—'}
						/>
					{/if}
					<ValueStepper
						id={`${id}-${side}-amount`}
						label={`${SIDE_LABEL[side]} ${timed ? 'time' : 'reps'}`}
						unit={timed ? 'seconds' : 'reps'}
						step={timed ? SECONDS_STEP : REPS_STEP}
						inputmode="tel"
						bind:value={sideValues[side].amount}
					/>
				</div>
			</div>
		{/each}
	{:else}
		<div class="grid {showWeight ? 'grid-cols-2' : 'grid-cols-1'} gap-3">
			{#if showWeight}
				<ValueStepper
					id={`${id}-weight`}
					label={assisted ? 'Assistance' : 'Weight'}
					unit="kg"
					step={weightStepG(activeLoadType) / 1000}
					bind:value={weightKg}
					placeholder={weightOptional ? '0' : '—'}
				/>
			{/if}
			{#if timed}
				<ValueStepper
					id={`${id}-duration`}
					label="Time"
					unit="seconds"
					step={SECONDS_STEP}
					inputmode="tel"
					bind:value={duration}
					disabled={holdStartedAt !== null}
				/>
			{:else}
				<ValueStepper
					id={`${id}-reps`}
					label="Reps"
					unit="reps"
					step={REPS_STEP}
					inputmode="tel"
					bind:value={reps}
				/>
			{/if}
		</div>
	{/if}

	{#if plateCalculation}
		<div class="flex flex-wrap items-center justify-center gap-1.5">
			{#if plateCalculation.achievable}
				<span class="text-muted-foreground mr-1 text-xs">Each side</span>
				{#each plateCalculation.perSide as plate}
					<Badge variant="secondary">{plate / 1000}</Badge>
				{:else}
					<Badge variant="secondary">Bar only</Badge>
				{/each}
			{:else}
				<span class="text-destructive text-xs">Not possible with your plates.</span>
			{/if}
		</div>
	{/if}

	{#if timed && !oneSided}
		<button
			type="button"
			class="flex h-12 items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition-colors {holdStartedAt ===
			null
				? 'bg-muted/60 hover:bg-muted'
				: 'bg-highlight/15 text-highlight'}"
			onclick={toggleHold}
		>
			{#if holdStartedAt === null}
				<PlayIcon class="size-4" />{parseSetEntry(duration, 'duration') &&
				duration !== initial.duration
					? 'Time another bout'
					: 'Start stopwatch'}
			{:else}
				<SquareIcon class="size-4" /><span class="tabular-nums"
					>Stop · {formatDuration(holdSeconds)}</span
				>
			{/if}
		</button>
	{/if}

	{#if message}<p class="text-destructive text-center text-sm" role="alert">{message}</p>{/if}

	<button
		type="submit"
		class="bg-highlight text-highlight-foreground shadow-highlight/20 flex h-16 items-center justify-center gap-2 rounded-2xl text-lg font-semibold shadow-lg transition-transform active:scale-[0.98] disabled:opacity-50"
		disabled={saving || deleting || holdStartedAt !== null}
	>
		{#if saving}<Spinner class="size-5" />{:else}<CheckIcon
				class="size-5"
				strokeWidth={2.75}
			/>{/if}
		{editing ? 'Save correction' : submitLabel}
	</button>

	<div class="flex items-center justify-between gap-3 px-1">
		<p class="text-muted-foreground min-w-0 truncate text-xs tabular-nums">
			{#if lastSession && !editing}Last time · {lastSession}{/if}
		</p>
		<button
			type="button"
			class="text-muted-foreground hover:text-foreground flex shrink-0 items-center gap-1 text-xs font-medium"
			aria-expanded={moreOpen}
			onclick={() => (moreOpen = !moreOpen)}
			>More options<ChevronDownIcon
				class="size-3.5 transition-transform {moreOpen ? 'rotate-180' : ''}"
			/></button
		>
	</div>
	{#if moreOpen}
		<div class="bg-muted/40 flex flex-col gap-3 rounded-2xl p-4">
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
			{#if activeLoadType === 'barbell'}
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
				<Field.FieldLabel for={`${id}-load-type`}>Weight tracking</Field.FieldLabel>
				<AppSelect
					id={`${id}-load-type`}
					bind:value={() => activeLoadType, setActiveLoadType}
					options={LOAD_TYPES.map(([value, label]) => ({ value, label }))}
				/>
			</Field.Field>
			<Field.Field orientation="horizontal">
				<Field.FieldContent>
					<Field.FieldLabel for={`${id}-sides`}>Each side separately</Field.FieldLabel>
					<Field.FieldDescription
						>A weight and {timed ? 'time' : 'reps'} for your right and left side.</Field.FieldDescription
					>
				</Field.FieldContent>
				<Switch id={`${id}-sides`} checked={oneSided} onCheckedChange={setOneSided} />
			</Field.Field>
			<Field.Field>
				<Field.FieldLabel for={`${id}-notes`}>Set note</Field.FieldLabel>
				<Input
					id={`${id}-notes`}
					bind:value={notes}
					maxlength={500}
					placeholder="Optional cue or pain note"
				/>
			</Field.Field>
			<p class="text-muted-foreground text-xs {oneSided ? 'hidden' : ''}">
				Had to pause mid-set? Type {timed ? '10+10+10' : '5+3+2'} and each part is saved.
			</p>
		</div>
	{/if}
</form>
