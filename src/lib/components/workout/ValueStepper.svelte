<script lang="ts">
	import MinusIcon from '@lucide/svelte/icons/minus';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { Button } from '$lib/components/ui/button';
	import { stepValue } from '$lib/domain/set-flow';

	let {
		id,
		label,
		value = $bindable(''),
		step,
		unit = '',
		inputmode = 'decimal',
		placeholder = '0',
		disabled = false
	}: {
		id: string;
		label: string;
		value?: string;
		step: number;
		unit?: string;
		inputmode?: 'decimal' | 'numeric' | 'tel';
		placeholder?: string;
		disabled?: boolean;
	} = $props();
</script>

<div class="bg-muted/40 border-border flex flex-col gap-1 rounded-2xl border p-2">
	<label for={id} class="text-muted-foreground px-1 text-xs font-medium tracking-wider uppercase"
		>{label}</label
	>
	<div class="flex items-center gap-2">
		<Button
			type="button"
			variant="outline"
			class="size-14 shrink-0 rounded-xl"
			aria-label={`Less ${label.toLowerCase()}`}
			{disabled}
			onclick={() => (value = stepValue(value, step, -1))}><MinusIcon class="size-6" /></Button
		>
		<div class="flex min-w-0 flex-1 items-baseline justify-center gap-1">
			<input
				{id}
				bind:value
				{inputmode}
				{placeholder}
				{disabled}
				autocomplete="off"
				class="placeholder:text-muted-foreground/50 focus-visible:bg-background/60 w-full min-w-0 rounded-lg border-0 bg-transparent py-1 text-center text-4xl font-semibold tabular-nums outline-none"
			/>
			{#if unit}<span class="text-muted-foreground shrink-0 text-base">{unit}</span>{/if}
		</div>
		<Button
			type="button"
			variant="outline"
			class="size-14 shrink-0 rounded-xl"
			aria-label={`More ${label.toLowerCase()}`}
			{disabled}
			onclick={() => (value = stepValue(value, step, 1))}><PlusIcon class="size-6" /></Button
		>
	</div>
</div>
