<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { parseDecimal } from '$lib/domain/numbers';

	export type PlanTarget = {
		setCount: number;
		minReps: number;
		maxReps: number;
		restSeconds: number;
		targetRir: number | null;
		notes: string | null;
	};

	let {
		idPrefix,
		initial,
		submitLabel,
		busy = false,
		onSubmit,
		onCancel
	}: {
		idPrefix: string;
		initial: PlanTarget;
		submitLabel: string;
		busy?: boolean;
		onSubmit: (target: PlanTarget) => void | Promise<void>;
		onCancel: () => void;
	} = $props();

	// Form fields start from the initial target; the form is recreated for each edit.
	// svelte-ignore state_referenced_locally
	let sets = $state(String(initial.setCount));
	// svelte-ignore state_referenced_locally
	let minReps = $state(String(initial.minReps));
	// svelte-ignore state_referenced_locally
	let maxReps = $state(String(initial.maxReps));
	// svelte-ignore state_referenced_locally
	let rest = $state(String(initial.restSeconds));
	// svelte-ignore state_referenced_locally
	let rir = $state(initial.targetRir === null ? '' : String(initial.targetRir));
	// svelte-ignore state_referenced_locally
	let notes = $state(initial.notes ?? '');
	let error = $state('');

	const isWhole = (value: number | null, min: number, max: number): value is number =>
		value !== null && Number.isInteger(value) && value >= min && value <= max;

	function submit() {
		const setCount = parseDecimal(sets);
		const low = parseDecimal(minReps);
		// A single rep target ("10") leaves the max empty.
		const high = String(maxReps).trim() === '' ? low : parseDecimal(maxReps);
		const restSeconds = parseDecimal(rest);
		const targetRir = String(rir).trim() === '' ? null : parseDecimal(rir);
		if (!isWhole(setCount, 1, 12)) return void (error = 'Sets must be between 1 and 12.');
		if (!isWhole(low, 1, 1000) || !isWhole(high, low, 1000)) {
			return void (error = 'Enter reps like 10, or a range like 8 to 12.');
		}
		if (!isWhole(restSeconds, 0, 3600)) return void (error = 'Rest must be 0–3600 seconds.');
		if (targetRir !== null && !isWhole(targetRir, 0, 10)) {
			return void (error = 'RIR must be between 0 and 10.');
		}
		error = '';
		void onSubmit({
			setCount,
			minReps: low,
			maxReps: high,
			restSeconds,
			targetRir,
			notes: notes.trim() || null
		});
	}
</script>

<Field.FieldGroup class="gap-3">
	<Field.FieldGroup class="grid grid-cols-[1fr_2fr] gap-3">
		<Field.Field>
			<Field.FieldLabel for={`${idPrefix}-sets`}>Sets</Field.FieldLabel>
			<Input id={`${idPrefix}-sets`} bind:value={sets} inputmode="numeric" />
		</Field.Field>
		<Field.Field>
			<Field.FieldLabel for={`${idPrefix}-min`}>Reps</Field.FieldLabel>
			<div class="flex items-center gap-2">
				<Input
					id={`${idPrefix}-min`}
					bind:value={minReps}
					inputmode="numeric"
					aria-label="Minimum reps"
				/>
				<span class="text-muted-foreground text-sm">to</span>
				<Input
					id={`${idPrefix}-max`}
					bind:value={maxReps}
					inputmode="numeric"
					aria-label="Maximum reps"
					placeholder="—"
				/>
			</div>
		</Field.Field>
	</Field.FieldGroup>
	<Field.FieldGroup class="grid grid-cols-2 gap-3">
		<Field.Field>
			<Field.FieldLabel for={`${idPrefix}-rest`}>Rest (seconds)</Field.FieldLabel>
			<Input id={`${idPrefix}-rest`} bind:value={rest} inputmode="numeric" />
		</Field.Field>
		<Field.Field>
			<Field.FieldLabel for={`${idPrefix}-rir`}
				>Target RIR <span class="text-muted-foreground">optional</span></Field.FieldLabel
			>
			<Input id={`${idPrefix}-rir`} bind:value={rir} inputmode="numeric" placeholder="—" />
		</Field.Field>
	</Field.FieldGroup>
	<Field.Field>
		<Field.FieldLabel for={`${idPrefix}-notes`}
			>Coach cue <span class="text-muted-foreground">optional</span></Field.FieldLabel
		>
		<Input
			id={`${idPrefix}-notes`}
			bind:value={notes}
			maxlength={1000}
			placeholder="Tempo, pause, setup…"
		/>
	</Field.Field>
	{#if error}<p class="text-destructive text-sm">{error}</p>{/if}
	<div class="grid grid-cols-2 gap-2">
		<Button variant="outline" disabled={busy} onclick={onCancel}>Cancel</Button>
		<Button disabled={busy} onclick={submit}>
			{#if busy}<Spinner data-icon="inline-start" />{/if}{submitLabel}
		</Button>
	</div>
</Field.FieldGroup>
