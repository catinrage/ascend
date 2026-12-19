<script lang="ts">
	let {
		values,
		invert = false,
		class: className = ''
	}: {
		values: number[];
		invert?: boolean;
		class?: string;
	} = $props();

	const width = 56;
	const height = 22;
	const padX = 3;
	const padY = 4;

	const plot = $derived.by(() => {
		if (values.length < 2) return null;
		const min = Math.min(...values);
		const max = Math.max(...values);
		const span = max - min;
		const usableW = width - padX * 2;
		const usableH = height - padY * 2;

		const coords = values.map((val, index) => {
			const x = padX + (index / (values.length - 1)) * usableW;
			const ratio = span === 0 ? 0.5 : (val - min) / span;
			const normalized = invert ? 1 - ratio : ratio;
			const y = padY + (1 - normalized) * usableH;
			return { x, y };
		});

		const line = coords
			.map((pt, index) => `${index === 0 ? 'M' : 'L'}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
			.join(' ');
		const last = coords[coords.length - 1];
		return { line, last };
	});
</script>

{#if plot}
	<svg
		{width}
		{height}
		viewBox="0 0 {width} {height}"
		class="shrink-0 overflow-visible {className}"
		aria-hidden="true"
	>
		<path
			d={plot.line}
			fill="none"
			class="stroke-primary/80"
			stroke-width="1.75"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
		<circle cx={plot.last.x} cy={plot.last.y} r="2.25" class="fill-primary" />
	</svg>
{:else}
	<span class="bg-border/60 h-px w-14 shrink-0 rounded-full" aria-hidden="true"></span>
{/if}
