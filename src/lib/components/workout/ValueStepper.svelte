<script lang="ts">
	import MinusIcon from '@lucide/svelte/icons/minus';
	import PlusIcon from '@lucide/svelte/icons/plus';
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

	const stepButton =
		'bg-background/70 text-foreground hover:bg-background flex h-12 items-center justify-center rounded-xl transition-transform active:scale-95 disabled:opacity-40';
</script>

<div class="bg-muted/60 flex min-w-0 flex-col items-center gap-1 rounded-3xl p-3">
	<label
		for={id}
		class="text-muted-foreground text-[0.68rem] font-semibold tracking-[0.16em] uppercase"
		>{label}</label
	>
	<input
		{id}
		bind:value
		{inputmode}
		{placeholder}
		{disabled}
		autocomplete="off"
		onfocus={(event) => event.currentTarget.select()}
		class="placeholder:text-muted-foreground/40 focus:bg-background/50 w-full min-w-0 rounded-xl border-0 bg-transparent p-0 text-center text-5xl leading-tight font-bold tracking-tight tabular-nums outline-none focus:ring-0"
	/>
	<span class="text-muted-foreground -mt-1 h-4 text-xs">{unit}</span>
	<div class="mt-2 grid w-full grid-cols-2 gap-2">
		<button
			type="button"
			class={stepButton}
			aria-label={`Less ${label.toLowerCase()}`}
			{disabled}
			onclick={() => (value = stepValue(value, step, -1))}><MinusIcon class="size-5" /></button
		>
		<button
			type="button"
			class={stepButton}
			aria-label={`More ${label.toLowerCase()}`}
			{disabled}
			onclick={() => (value = stepValue(value, step, 1))}><PlusIcon class="size-5" /></button
		>
	</div>
</div>
