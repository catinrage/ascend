<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import { Spinner } from '$lib/components/ui/spinner';
	import { formatClock } from '$lib/domain/timer';

	const RING_RADIUS = 46;
	const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
	const NUDGE_MS = 15_000;

	let {
		remainingMs,
		totalMs,
		logged,
		upNext,
		records = [],
		undoing = false,
		onSkip,
		onExtend,
		onUndo
	}: {
		remainingMs: number;
		totalMs: number;
		/** The set just logged, e.g. `Set 2 of 3 · 10 kg × 12`. */
		logged: string;
		/** What comes after the rest: `Set 3 of 3` with `15 kg × 12`, or the next exercise. */
		upNext: { title: string; detail: string | null };
		/** Bests the set just logged beat: `Heaviest yet`, `Left · Most reps yet`. */
		records?: string[];
		undoing?: boolean;
		onSkip: () => void;
		/** Adds (or with a negative amount, takes off) rest time. */
		onExtend: (ms: number) => void;
		/** Takes back the set just logged; missing when it cannot be undone yet. */
		onUndo?: () => void;
	} = $props();

	const progress = $derived(totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 0);
	const nudge =
		'bg-muted/60 hover:bg-muted flex size-14 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-transform active:scale-95';
</script>

<section class="flex flex-col items-center gap-6 pt-2" aria-label="Rest">
	<p
		class="bg-highlight/15 text-highlight flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium tabular-nums"
	>
		<CheckIcon class="size-4" strokeWidth={2.75} />{logged}
	</p>
	{#if records.length}
		<div
			class="bg-highlight text-highlight-foreground shadow-highlight/30 flex w-full items-center gap-3 rounded-2xl px-4 py-3 shadow-lg"
			role="status"
		>
			<TrophyIcon class="size-6 shrink-0" />
			<div class="flex min-w-0 flex-col">
				<span class="text-[0.68rem] font-semibold tracking-[0.16em] uppercase opacity-80"
					>New personal record</span
				>
				<span class="font-semibold">{records.join(' · ')}</span>
			</div>
		</div>
	{/if}

	<div class="relative size-64">
		<svg viewBox="0 0 100 100" class="size-full -rotate-90" aria-hidden="true">
			<circle cx="50" cy="50" r={RING_RADIUS} class="stroke-muted" stroke-width="5" fill="none" />
			<circle
				cx="50"
				cy="50"
				r={RING_RADIUS}
				class="stroke-highlight transition-[stroke-dashoffset] duration-300 ease-linear"
				stroke-width="5"
				stroke-linecap="round"
				fill="none"
				stroke-dasharray={RING_LENGTH}
				stroke-dashoffset={RING_LENGTH * (1 - progress)}
			/>
		</svg>
		<div class="absolute inset-0 flex flex-col items-center justify-center gap-1">
			<span class="text-muted-foreground text-[0.68rem] font-semibold tracking-[0.2em]">REST</span>
			<span class="text-6xl font-bold tracking-tight tabular-nums">{formatClock(remainingMs)}</span>
		</div>
	</div>

	<div class="flex w-full items-center gap-3">
		<button
			type="button"
			class={nudge}
			aria-label="15 seconds less rest"
			onclick={() => onExtend(-NUDGE_MS)}>−15</button
		>
		<button
			type="button"
			class="bg-highlight text-highlight-foreground shadow-highlight/20 h-14 flex-1 rounded-full text-base font-semibold shadow-lg transition-transform active:scale-[0.98]"
			onclick={onSkip}>Skip rest</button
		>
		<button
			type="button"
			class={nudge}
			aria-label="15 seconds more rest"
			onclick={() => onExtend(NUDGE_MS)}>+15</button
		>
	</div>

	<div class="bg-muted/60 flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3">
		<div class="flex min-w-0 flex-col">
			<span class="text-muted-foreground text-[0.68rem] font-semibold tracking-[0.16em]"
				>UP NEXT</span
			>
			<span class="truncate font-semibold">{upNext.title}</span>
		</div>
		{#if upNext.detail}
			<span class="text-muted-foreground shrink-0 text-sm tabular-nums">{upNext.detail}</span>
		{/if}
	</div>

	{#if onUndo}
		<button
			type="button"
			class="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-sm"
			disabled={undoing}
			onclick={onUndo}
			>{#if undoing}<Spinner class="size-4" />{:else}<UndoIcon class="size-4" />{/if}Undo this set</button
		>
	{/if}
</section>
