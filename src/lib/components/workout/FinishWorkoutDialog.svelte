<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { Textarea } from '$lib/components/ui/textarea';
	import { SATISFACTION_OPTIONS } from '$lib/domain/satisfaction';
	import { parseDecimal } from '$lib/domain/numbers';
	import { cn } from '$lib/utils';

	export type FinishDetails = {
		satisfaction: number | null;
		reflection: string | null;
		energyAfter: number | null;
		difficulty: number | null;
		painLevel: 'none' | 'mild' | 'moderate' | 'severe' | null;
		bodyWeightG: number | null;
	};

	let {
		open = $bindable(false),
		busy,
		error,
		summary,
		onFinish
	}: {
		open?: boolean;
		busy: boolean;
		error: string;
		/** e.g. "5 exercises · 14 sets · 58 min" */
		summary: string;
		onFinish: (details: FinishDetails) => void;
	} = $props();

	let satisfaction = $state<number | null>(null);
	let reflection = $state('');
	let moreOpen = $state(false);
	let energy = $state('');
	let difficulty = $state('');
	let pain = $state('');
	let bodyWeightKg = $state('');
	let localError = $state('');

	const scoreOptions = [
		{ value: '', label: 'Not recorded' },
		...[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: `${value} / 5` }))
	];
	const painOptions = [
		{ value: '', label: 'Not recorded' },
		{ value: 'none', label: 'None' },
		{ value: 'mild', label: 'Mild' },
		{ value: 'moderate', label: 'Moderate' },
		{ value: 'severe', label: 'Severe' }
	];

	function submit() {
		const weight = parseDecimal(bodyWeightKg);
		if (weight !== null && (weight <= 0 || weight > 500)) {
			localError = 'Enter a valid body weight or leave it blank.';
			return;
		}
		localError = '';
		onFinish({
			satisfaction,
			reflection: reflection.trim() || null,
			energyAfter: energy === '' ? null : Number(energy),
			difficulty: difficulty === '' ? null : Number(difficulty),
			painLevel: pain === '' ? null : (pain as FinishDetails['painLevel']),
			bodyWeightG: weight === null ? null : Math.round(weight * 1000)
		});
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-h-[90dvh] overflow-y-auto sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>How was today's training?</Dialog.Title>
			<Dialog.Description>{summary}</Dialog.Description>
		</Dialog.Header>

		<div class="flex flex-col gap-4">
			<div
				class="grid grid-cols-5 gap-1.5"
				role="radiogroup"
				aria-label="How satisfied are you with this workout?"
			>
				{#each SATISFACTION_OPTIONS as option (option.value)}
					<button
						type="button"
						role="radio"
						aria-checked={satisfaction === option.value}
						class={cn(
							'border-border flex flex-col items-center gap-1 rounded-xl border px-1 py-2.5 transition-colors',
							satisfaction === option.value
								? 'border-primary bg-primary/15 text-foreground'
								: 'text-muted-foreground hover:bg-muted/60'
						)}
						onclick={() => (satisfaction = satisfaction === option.value ? null : option.value)}
					>
						<span class="text-lg font-semibold tabular-nums">{option.value}</span>
						<span class="text-[11px] leading-tight">{option.label}</span>
					</button>
				{/each}
			</div>

			<Field.Field>
				<Field.FieldLabel for="finish-reflection"
					>Notes <span class="text-muted-foreground">optional</span></Field.FieldLabel
				>
				<Textarea
					id="finish-reflection"
					bind:value={reflection}
					rows={3}
					maxlength={2000}
					placeholder="What went well, what was hard, anything for your coach…"
				/>
			</Field.Field>

			<button
				type="button"
				class="text-muted-foreground flex items-center gap-1 self-start text-sm"
				aria-expanded={moreOpen}
				onclick={() => (moreOpen = !moreOpen)}
			>
				More details
				<ChevronDownIcon class={cn('size-4 transition-transform', moreOpen && 'rotate-180')} />
			</button>
			{#if moreOpen}
				<Field.FieldGroup class="grid grid-cols-2 gap-3">
					<Field.Field>
						<Field.FieldLabel for="finish-energy">Energy after</Field.FieldLabel>
						<AppSelect id="finish-energy" options={scoreOptions} bind:value={energy} />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="finish-difficulty">Difficulty</Field.FieldLabel>
						<AppSelect id="finish-difficulty" options={scoreOptions} bind:value={difficulty} />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="finish-pain">Pain</Field.FieldLabel>
						<AppSelect id="finish-pain" options={painOptions} bind:value={pain} />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="finish-weight">Body weight kg</Field.FieldLabel>
						<Input
							id="finish-weight"
							bind:value={bodyWeightKg}
							inputmode="decimal"
							placeholder="Optional"
						/>
					</Field.Field>
				</Field.FieldGroup>
			{/if}

			{#if localError || error}<p class="text-destructive text-sm">{localError || error}</p>{/if}
		</div>

		<Dialog.Footer class="grid grid-cols-2 gap-2">
			<Button variant="outline" disabled={busy} onclick={() => (open = false)}>Keep training</Button
			>
			<Button disabled={busy} onclick={submit}>
				{#if busy}<Spinner data-icon="inline-start" />{:else}<CheckIcon
						data-icon="inline-start"
					/>{/if}Finish workout
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
