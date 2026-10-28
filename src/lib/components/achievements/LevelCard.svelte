<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import FlameIcon from '@lucide/svelte/icons/flame';
	import * as Card from '$lib/components/ui/card';
	import { Progress } from '$lib/components/ui/progress';
	import type { Achievements } from '$lib/domain/achievements';

	let {
		level,
		streak,
		href = null
	}: Pick<Achievements, 'level' | 'streak'> & {
		/** Makes the whole card a link, e.g. to the achievements page. */
		href?: string | null;
	} = $props();

	const percent = $derived(Math.round((level.xpIntoLevel / level.xpForNext) * 100));
	const weekLabel = $derived(
		streak.thisWeek >= streak.weeklyTarget
			? 'Weekly target hit'
			: `${streak.thisWeek} of ${streak.weeklyTarget} workouts this week`
	);
</script>

{#snippet body()}
	<Card.Header>
		<div class="flex items-center justify-between gap-3">
			<div class="flex items-center gap-3">
				<span
					class="bg-primary text-primary-foreground flex size-11 shrink-0 items-center justify-center rounded-xl text-lg font-semibold tabular-nums"
					>{level.level}</span
				>
				<div class="flex flex-col gap-0.5">
					<Card.Title class="text-base">Level {level.level} · {level.title}</Card.Title>
					<Card.Description class="tabular-nums"
						>{level.xpForNext - level.xpIntoLevel} XP to level {level.level + 1}</Card.Description
					>
				</div>
			</div>
			{#if href}<ChevronRightIcon class="text-muted-foreground size-4 shrink-0" />{/if}
		</div>
	</Card.Header>
	<Card.Content class="flex flex-col gap-3">
		<Progress value={percent} aria-label="Progress to the next level" />
		<div class="flex items-center justify-between gap-3 text-sm">
			<span class="flex items-center gap-1.5 font-medium">
				<FlameIcon
					class={streak.current ? 'text-warning size-4' : 'text-muted-foreground size-4'}
				/>
				{streak.current}-week streak
			</span>
			<span class="text-muted-foreground text-xs tabular-nums">{weekLabel}</span>
		</div>
	</Card.Content>
{/snippet}

{#if href}
	<a {href} class="block rounded-xl transition-opacity active:opacity-80">
		<Card.Root size="sm">{@render body()}</Card.Root>
	</a>
{:else}
	<Card.Root size="sm">{@render body()}</Card.Root>
{/if}
