<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import CloudOffIcon from '@lucide/svelte/icons/cloud-off';
	import { isAssisted } from '$lib/domain/assisted';
	import { setParts } from '$lib/domain/set-label';

	type TrackSet = {
		reps: number | null;
		durationSeconds: number | null;
		displayWeightG: number | null;
		bouts?: number[] | null;
		loadType?: string;
		/** Saved on this device, not yet synced. */
		pending?: boolean;
	};

	let {
		sets,
		setCount,
		current,
		selected = null,
		assisted = false,
		onSelect
	}: {
		/** Sets logged so far, in order. */
		sets: TrackSet[];
		/** The planned number of sets, or null when there is no plan to follow. */
		setCount: number | null;
		/** Whether a new set is being entered now, after the logged ones. */
		current: boolean;
		/** The logged set being corrected. */
		selected?: number | null;
		/** The weights are assistance (an assisted dip machine). */
		assisted?: boolean;
		onSelect: (index: number) => void;
	} = $props();

	const slots = $derived(Math.max(setCount ?? 0, sets.length + (current ? 1 : 0)));
</script>

<ol class="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1" aria-label="Sets">
	{#each Array.from({ length: slots }, (_, index) => index) as index (index)}
		{@const set = sets[index]}
		{#if set}
			{@const setAssisted = set.loadType ? isAssisted(set.loadType) : assisted}
			{@const parts = setParts({ ...set, assisted: setAssisted })}
			<li class="min-w-[4.75rem] flex-1 snap-start">
				<button
					type="button"
					aria-label={`Set ${index + 1}: ${parts.load ?? ''} ${parts.amount}. Edit`}
					aria-pressed={selected === index}
					onclick={() => onSelect(index)}
					class="bg-muted/60 hover:bg-muted flex h-[4.5rem] w-full flex-col justify-between rounded-2xl px-3 py-2 text-left transition-colors {selected ===
					index
						? 'ring-highlight ring-2'
						: ''}"
				>
					<span
						class="text-muted-foreground flex items-center justify-between text-[0.65rem] font-semibold tracking-wider"
						>SET {index + 1}
						{#if set.pending}<CloudOffIcon class="size-3" />{:else}<CheckIcon
								class="text-highlight size-3.5"
							/>{/if}</span
					>
					<span class="flex flex-col leading-tight tabular-nums">
						{#if parts.load}<span class="text-sm font-semibold">{parts.load}</span>{/if}
						<span class={parts.load ? 'text-muted-foreground text-xs' : 'text-sm font-semibold'}
							>{parts.amount}</span
						>
					</span>
				</button>
			</li>
		{:else if index === sets.length && current}
			<li class="min-w-[4.75rem] flex-1 snap-start" aria-current="step">
				<div
					class="border-highlight bg-highlight/10 flex h-[4.5rem] flex-col justify-between rounded-2xl border-2 px-3 py-2"
				>
					<span class="text-highlight text-[0.65rem] font-semibold tracking-wider"
						>SET {index + 1}</span
					>
					<span class="text-highlight text-sm font-semibold">Now</span>
				</div>
			</li>
		{:else}
			<li class="min-w-[4.75rem] flex-1 snap-start">
				<div
					class="border-border text-muted-foreground/70 flex h-[4.5rem] flex-col justify-between rounded-2xl border border-dashed px-3 py-2"
				>
					<span class="text-[0.65rem] font-semibold tracking-wider">SET {index + 1}</span>
					<span class="text-sm">—</span>
				</div>
			</li>
		{/if}
	{/each}
</ol>
