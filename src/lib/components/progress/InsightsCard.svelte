<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import ClockIcon from '@lucide/svelte/icons/clock';
	import ScaleIcon from '@lucide/svelte/icons/scale';
	import TrendingUpIcon from '@lucide/svelte/icons/trending-up';
	import PauseIcon from '@lucide/svelte/icons/circle-pause';
	import * as Card from '$lib/components/ui/card';
	import type { Insight } from '$lib/domain/insights';

	let {
		insights,
		limit = null,
		title = 'What the log shows',
		moreHref = null
	}: {
		insights: Insight[];
		/** Shows only the first few, with a link to the rest. */
		limit?: number | null;
		title?: string;
		/** Where the rest are listed when some are left out. */
		moreHref?: string | null;
	} = $props();

	const shown = $derived(limit === null ? insights : insights.slice(0, limit));
	const icons = {
		rising: TrendingUpIcon,
		stalled: PauseIcon,
		duration: ClockIcon,
		bodyweight: ScaleIcon
	};
	const toneClass = {
		good: 'bg-highlight/15 text-highlight',
		watch: 'bg-warning/15 text-warning',
		neutral: 'bg-muted text-muted-foreground'
	};
</script>

{#if shown.length}
	<Card.Root size="sm">
		<Card.Header>
			<Card.Title class="text-base">{title}</Card.Title>
		</Card.Header>
		<Card.Content class="flex flex-col gap-1">
			{#each shown as insight, index (index)}
				{@const Icon = icons[insight.kind]}
				{#snippet body()}
					<span
						class="flex size-8 shrink-0 items-center justify-center rounded-lg {toneClass[
							insight.tone
						]}"><Icon class="size-4" /></span
					>
					<span class="flex min-w-0 flex-col gap-0.5">
						<span class="text-sm font-medium">{insight.subject}</span>
						<span class="text-muted-foreground text-xs tabular-nums">{insight.text}</span>
					</span>
				{/snippet}
				{#if insight.exerciseId}
					<a
						href={`/progress/${insight.exerciseId}`}
						class="hover:bg-muted/50 -mx-2 flex items-center gap-3 rounded-lg p-2 transition-colors"
						>{@render body()}<ChevronRightIcon
							class="text-muted-foreground ml-auto size-4 shrink-0"
						/></a
					>
				{:else}
					<div class="-mx-2 flex items-center gap-3 p-2">{@render body()}</div>
				{/if}
			{/each}
			{#if moreHref && limit !== null && insights.length > limit}
				<a href={moreHref} class="text-muted-foreground hover:text-foreground px-0 pt-1 text-xs"
					>{insights.length - limit} more on Progress</a
				>
			{/if}
		</Card.Content>
	</Card.Root>
{/if}
