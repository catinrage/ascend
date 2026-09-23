<script lang="ts">
	import { onMount } from 'svelte';
	import { chartDomain, xPercent, yPercent } from '$lib/domain/chart';

	type Point = { label: string; value: number; trend?: number | null };

	let {
		points,
		valueName,
		trendName,
		unit,
		decimals = 1,
		height = 'h-44'
	}: {
		points: Point[];
		valueName: string;
		trendName?: string;
		unit: string;
		decimals?: number;
		height?: string;
	} = $props();

	let activeIndex = $state<number | null>(null);
	let revealed = $state(false);

	onMount(() => {
		requestAnimationFrame(() => (revealed = true));
	});

	const hasTrend = $derived(Boolean(trendName) && points.some((point) => point.trend != null));
	const domain = $derived(
		chartDomain([...points.map((point) => point.value), ...points.map((point) => point.trend)])
	);
	const positions = $derived(
		points.map((point, index) => ({
			x: xPercent(index, points.length),
			y: yPercent(point.value, domain),
			trendY: point.trend == null ? null : yPercent(point.trend, domain)
		}))
	);
	const valuePath = $derived(linePath(positions.map(({ x, y }) => ({ x, y }))));
	const trendPath = $derived(
		linePath(positions.map(({ x, trendY }) => (trendY == null ? null : { x, y: trendY })))
	);
	const selected = $derived(activeIndex ?? points.length - 1);
	const selectedPoint = $derived(points[selected]);
	const selectedPosition = $derived(positions[selected]);
	const xLabels = $derived(
		points.length <= 1
			? points.map((point) => point.label)
			: points.length < 5
				? [points[0].label, points[points.length - 1].label]
				: [
						points[0].label,
						points[Math.floor((points.length - 1) / 2)].label,
						points[points.length - 1].label
					]
	);

	function linePath(coordinates: ({ x: number; y: number } | null)[]) {
		let path = '';
		let drawing = false;
		for (const coordinate of coordinates) {
			if (!coordinate) {
				drawing = false;
				continue;
			}
			path += `${drawing ? 'L' : 'M'}${coordinate.x} ${coordinate.y} `;
			drawing = true;
		}
		return path.trim();
	}

	function format(value: number) {
		return `${value.toFixed(decimals)} ${unit}`;
	}

	function selectFromPointer(event: PointerEvent) {
		const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const ratio = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
		activeIndex = Math.round(ratio * (points.length - 1));
	}

	function handleKey(event: KeyboardEvent) {
		const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
		if (!step) return;
		event.preventDefault();
		activeIndex = Math.min(points.length - 1, Math.max(0, selected + step));
	}
</script>

<figure class="flex flex-col gap-3">
	<figcaption class="flex items-end justify-between gap-3">
		<div class="flex min-w-0 flex-col" aria-live="polite">
			<span class="text-muted-foreground text-xs">{selectedPoint?.label}</span>
			<span class="text-2xl font-semibold tracking-tight tabular-nums">
				{selectedPoint ? format(selectedPoint.value) : '—'}
			</span>
			{#if hasTrend && selectedPoint?.trend != null}
				<span class="text-primary text-xs tabular-nums">
					{trendName}
					{format(selectedPoint.trend)}
				</span>
			{/if}
		</div>
		<div class="text-muted-foreground flex shrink-0 flex-col items-end gap-1 text-xs">
			<span class="flex items-center gap-1.5">
				<span
					class={hasTrend ? 'bg-muted-foreground size-1.5 rounded-full' : 'bg-primary h-0.5 w-3'}
				></span>{valueName}
			</span>
			{#if hasTrend}
				<span class="flex items-center gap-1.5"
					><span class="bg-primary h-0.5 w-3 rounded-full"></span>{trendName}</span
				>
			{/if}
		</div>
	</figcaption>

	<div
		class="focus-visible:ring-ring/50 relative {height} w-full cursor-crosshair touch-pan-y rounded-lg outline-none select-none focus-visible:ring-3"
		role="slider"
		tabindex="0"
		aria-label={`${valueName} chart`}
		aria-valuemin={0}
		aria-valuemax={points.length - 1}
		aria-valuenow={selected}
		aria-valuetext={selectedPoint ? `${selectedPoint.label}: ${format(selectedPoint.value)}` : ''}
		onpointermove={selectFromPointer}
		onpointerdown={selectFromPointer}
		onpointerleave={() => (activeIndex = null)}
		onkeydown={handleKey}
	>
		<div class="absolute inset-y-2 right-10 left-0">
			<svg
				class="absolute inset-0 size-full overflow-visible"
				viewBox="0 0 100 100"
				preserveAspectRatio="none"
				aria-hidden="true"
			>
				{#each [0, 33.333, 66.667, 100] as gridY (gridY)}
					<line
						x1="0"
						x2="100"
						y1={gridY}
						y2={gridY}
						class="stroke-border"
						stroke-dasharray={gridY === 100 ? undefined : '2 3'}
						vector-effect="non-scaling-stroke"
					/>
				{/each}
				{#if selectedPosition}
					<line
						x1={selectedPosition.x}
						x2={selectedPosition.x}
						y1="0"
						y2="100"
						class="stroke-muted-foreground/40"
						vector-effect="non-scaling-stroke"
					/>
				{/if}
			</svg>
			<div
				class="absolute inset-0 transition-[clip-path] duration-700 ease-out motion-reduce:transition-none {revealed
					? '[clip-path:inset(-10%_-2%_-10%_-2%)]'
					: '[clip-path:inset(-10%_100%_-10%_-2%)]'}"
			>
				<svg
					class="absolute inset-0 size-full overflow-visible"
					viewBox="0 0 100 100"
					preserveAspectRatio="none"
					aria-hidden="true"
				>
					<path
						d={valuePath}
						fill="none"
						class={hasTrend ? 'stroke-muted-foreground/45' : 'stroke-primary'}
						stroke-width={hasTrend ? 1.5 : 2.5}
						stroke-linecap="round"
						stroke-linejoin="round"
						vector-effect="non-scaling-stroke"
					/>
					{#if hasTrend}
						<path
							d={trendPath}
							fill="none"
							class="stroke-primary"
							stroke-width="3"
							stroke-linecap="round"
							stroke-linejoin="round"
							vector-effect="non-scaling-stroke"
						/>
					{/if}
				</svg>
				{#each positions as position, index (index)}
					<span
						class="absolute size-1.5 -translate-1/2 rounded-full {hasTrend
							? 'bg-muted-foreground/70'
							: 'bg-primary'}"
						style:left={`${position.x}%`}
						style:top={`${position.y}%`}
					></span>
				{/each}
			</div>
			{#if selectedPosition}
				<span
					class="bg-background border-primary absolute size-3.5 -translate-1/2 rounded-full border-2 shadow-sm"
					style:left={`${selectedPosition.x}%`}
					style:top={`${selectedPosition.trendY ?? selectedPosition.y}%`}
				></span>
			{/if}
		</div>
		<div
			class="text-muted-foreground pointer-events-none absolute inset-y-0 right-0 flex w-9 flex-col justify-between py-1 text-right text-[10px] tabular-nums"
			aria-hidden="true"
		>
			<span>{domain.max.toFixed(decimals)}</span>
			<span>{domain.min.toFixed(decimals)}</span>
		</div>
	</div>

	<div class="text-muted-foreground flex justify-between pr-10 text-[11px]" aria-hidden="true">
		{#each xLabels as label, index (index)}<span>{label}</span>{/each}
	</div>
</figure>
