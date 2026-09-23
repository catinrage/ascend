<script lang="ts">
	import { onMount } from 'svelte';
	import { chartDomain } from '$lib/domain/chart';

	type Bar = { label: string; value: number; detail?: string };

	let {
		bars,
		valueName,
		formatValue,
		height = 'h-44'
	}: {
		bars: Bar[];
		valueName: string;
		formatValue: (value: number) => string;
		height?: string;
	} = $props();

	let activeIndex = $state<number | null>(null);
	let revealed = $state(false);

	onMount(() => {
		requestAnimationFrame(() => (revealed = true));
	});

	const max = $derived(
		chartDomain(
			bars.map((bar) => bar.value),
			{ zeroBaseline: true }
		).max
	);
	const lastNonZero = $derived(bars.findLastIndex((bar) => bar.value > 0));
	const selected = $derived(activeIndex ?? (lastNonZero >= 0 ? lastNonZero : bars.length - 1));
	const selectedBar = $derived(bars[selected]);
	const isEmpty = $derived(bars.every((bar) => bar.value <= 0));
</script>

<figure class="flex flex-col gap-3">
	<figcaption class="flex flex-col" aria-live="polite">
		<span class="text-muted-foreground text-xs">{selectedBar?.label} · {valueName}</span>
		<span class="text-2xl font-semibold tracking-tight tabular-nums">
			{selectedBar ? formatValue(selectedBar.value) : '—'}
		</span>
		{#if selectedBar?.detail}
			<span class="text-muted-foreground text-xs">{selectedBar.detail}</span>
		{/if}
	</figcaption>

	<div class="relative {height} w-full">
		<div
			class="pointer-events-none absolute inset-0 flex flex-col justify-between"
			aria-hidden="true"
		>
			{#each [0, 1, 2, 3] as line (line)}
				<div class="border-border w-full border-t {line === 3 ? '' : 'border-dashed'}"></div>
			{/each}
		</div>
		{#if isEmpty}
			<p
				class="text-muted-foreground absolute inset-0 flex items-center justify-center text-center text-sm"
			>
				Nothing recorded in this range yet.
			</p>
		{/if}
		<div class="absolute inset-0 flex items-end gap-1.5">
			{#each bars as bar, index (index)}
				<button
					type="button"
					class="group focus-visible:ring-ring/50 flex h-full flex-1 items-end justify-center rounded-md outline-none focus-visible:ring-3"
					aria-label={`${bar.label}: ${formatValue(bar.value)}`}
					aria-pressed={index === selected}
					onclick={() => (activeIndex = index)}
					onpointerenter={() => (activeIndex = index)}
				>
					<span
						class="w-full max-w-10 rounded-t-md transition-[height,background-color] duration-500 ease-out motion-reduce:transition-none {index ===
						selected
							? 'bg-primary'
							: 'bg-primary/35 group-hover:bg-primary/60'}"
						style:height={revealed && bar.value > 0
							? `max(4px, ${(bar.value / max) * 100}%)`
							: bar.value > 0
								? '0%'
								: '2px'}
					></span>
				</button>
			{/each}
		</div>
	</div>

	<div class="text-muted-foreground flex gap-1.5 text-[10px]" aria-hidden="true">
		{#each bars as bar, index (index)}
			<span class="flex-1 truncate text-center {index === selected ? 'text-foreground' : ''}"
				>{bar.label}</span
			>
		{/each}
	</div>
</figure>
