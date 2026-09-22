<script lang="ts">
	import DeleteIcon from '@lucide/svelte/icons/delete';
	import { cn } from '$lib/utils';

	let {
		pin = $bindable(''),
		disabled = false,
		invalid = false,
		onEdit
	}: { pin: string; disabled?: boolean; invalid?: boolean; onEdit?: () => void } = $props();

	function press(digit: string) {
		if (disabled || pin.length >= 4) return;
		pin = (pin + digit).slice(0, 4);
		onEdit?.();
	}

	function backspace() {
		if (disabled) return;
		pin = pin.slice(0, -1);
		onEdit?.();
	}

	function dotClass(index: number): string {
		return cn(
			'size-3 rounded-full border transition-all duration-200 ease-out',
			index < pin.length
				? 'border-primary bg-primary scale-110 shadow-[0_0_18px_color-mix(in_oklch,var(--primary),transparent_40%)]'
				: 'border-border bg-muted',
			invalid && 'border-destructive bg-destructive'
		);
	}
</script>

<div class="flex w-full flex-col items-center gap-7">
	<div
		class={cn('flex gap-3', invalid && 'animate-shake')}
		aria-label={`${pin.length} of 4 PIN digits entered`}
		aria-live="polite"
	>
		{#each [0, 1, 2, 3] as i}
			<div class={dotClass(i)}></div>
		{/each}
	</div>

	<div class="grid w-full max-w-72 grid-cols-3 gap-2" aria-label="PIN keypad">
		{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as digit, index}
			<button
				type="button"
				aria-label={`Digit ${digit}`}
				class="bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring focus-visible:ring-offset-background flex h-16 items-center justify-center rounded-2xl text-2xl font-semibold tabular-nums shadow-xs transition-all duration-150 ease-out hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-offset-2 active:translate-y-0 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
				style:animation-delay={`${index * 35}ms`}
				{disabled}
				onclick={() => press(digit)}
			>
				{digit}
			</button>
		{/each}
		<div></div>
		<button
			type="button"
			aria-label="Digit 0"
			class="bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring focus-visible:ring-offset-background flex h-16 items-center justify-center rounded-2xl text-2xl font-semibold tabular-nums shadow-xs transition-all duration-150 ease-out hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-offset-2 active:translate-y-0 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
			{disabled}
			onclick={() => press('0')}
		>
			0
		</button>
		<button
			type="button"
			aria-label="Delete last PIN digit"
			class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring focus-visible:ring-offset-background flex h-16 items-center justify-center rounded-2xl transition-all duration-150 ease-out hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-offset-2 active:translate-y-0 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
			disabled={disabled || pin.length === 0}
			onclick={backspace}
		>
			<DeleteIcon class="size-5" />
		</button>
	</div>
</div>
