<script lang="ts">
	import SkipForwardIcon from '@lucide/svelte/icons/skip-forward';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import { Button } from '$lib/components/ui/button';
	import { Spinner } from '$lib/components/ui/spinner';
	import { formatClock } from '$lib/domain/timer';

	let {
		remainingMs,
		totalMs,
		logged,
		upNext,
		undoing = false,
		onSkip,
		onExtend,
		onUndo
	}: {
		remainingMs: number;
		totalMs: number;
		/** The set just logged, e.g. `Set 2 of 3 · 10 kg × 12`. */
		logged: string;
		/** What comes after the rest, e.g. `Set 3 of 3` or `Leverage Iso Row`. */
		upNext: string;
		undoing?: boolean;
		onSkip: () => void;
		onExtend: (ms: number) => void;
		/** Takes back the set just logged; missing when it cannot be undone yet. */
		onUndo?: () => void;
	} = $props();

	const progress = $derived(totalMs > 0 ? Math.min(1, remainingMs / totalMs) : 0);
</script>

<section
	class="bg-card border-border flex flex-col items-center gap-5 rounded-2xl border px-4 py-6 shadow-sm"
	aria-label="Rest"
>
	<div class="flex flex-col items-center gap-1 text-center">
		<span class="text-primary text-xs font-semibold tracking-widest">LOGGED</span>
		<span class="text-sm font-medium tabular-nums">{logged}</span>
	</div>
	<div class="flex flex-col items-center gap-3">
		<span class="text-muted-foreground text-xs font-semibold tracking-widest">REST</span>
		<span class="font-mono text-7xl font-semibold tabular-nums" aria-live="off"
			>{formatClock(remainingMs)}</span
		>
		<div class="bg-muted h-1.5 w-48 overflow-hidden rounded-full">
			<div
				class="bg-primary h-full origin-left rounded-full transition-transform duration-300"
				style:transform={`scaleX(${progress})`}
			></div>
		</div>
	</div>
	<p class="text-muted-foreground text-sm">
		Up next: <span class="text-foreground font-medium">{upNext}</span>
	</p>
	<div class="grid w-full grid-cols-[1fr_auto] gap-2">
		<Button class="h-12 text-base" onclick={onSkip}
			><SkipForwardIcon data-icon="inline-start" />Skip rest</Button
		>
		<Button class="h-12" variant="outline" onclick={() => onExtend(15_000)}>+15s</Button>
	</div>
	{#if onUndo}
		<Button
			variant="ghost"
			size="sm"
			class="text-muted-foreground"
			disabled={undoing}
			onclick={onUndo}
			>{#if undoing}<Spinner data-icon="inline-start" />{:else}<UndoIcon
					data-icon="inline-start"
				/>{/if}Undo this set</Button
		>
	{/if}
</section>
