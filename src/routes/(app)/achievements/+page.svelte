<script lang="ts">
	import AppLoading from '$lib/components/AppLoading.svelte';
	import BadgeMark from '$lib/components/achievements/BadgeMark.svelte';
	import LevelCard from '$lib/components/achievements/LevelCard.svelte';
	import ListGroup from '$lib/components/list/ListGroup.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Progress } from '$lib/components/ui/progress';
	import { ACHIEVEMENT_GROUPS, XP } from '$lib/domain/achievements';
	import { getAchievementsData } from '$lib/features/achievements/achievements.remote';
	import { browserTimeZone } from '$lib/features/achievements/time-zone';

	const result = $derived(await getAchievementsData(browserTimeZone()));
	const unlockedCount = $derived(result.badges.filter((badge) => badge.unlockedAt).length);

	function unlockedLabel(at: number) {
		return `Unlocked ${new Date(at).toLocaleDateString(undefined, {
			month: 'short',
			day: 'numeric',
			year: 'numeric'
		})}`;
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">ACHIEVEMENTS</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Achievements</h1>
			<p class="text-muted-foreground text-sm">
				{unlockedCount} of {result.badges.length} badges unlocked
			</p>
		</header>

		<LevelCard level={result.level} streak={result.streak} />
		<p class="text-muted-foreground -mt-2 px-1 text-xs">
			{XP.set} XP a set · {XP.workout} a workout · {XP.record} a record · {XP.badge} a badge. Habits earn
			10 XP each, 15 per perfect day and 50 for every seven consecutive perfect days. Weeks start on Monday.
		</p>

		{#each ACHIEVEMENT_GROUPS as group (group.id)}
			<ListGroup title={group.title}>
				{#each result.badges.filter((badge) => badge.group === group.id) as badge (badge.id)}
					{#snippet body()}
						<BadgeMark icon={badge.icon} unlocked={badge.unlockedAt !== null} />
						<span class="flex min-w-0 flex-1 flex-col gap-1">
							<span class="flex items-baseline justify-between gap-2">
								<span class="text-sm font-medium {badge.unlockedAt ? '' : 'text-muted-foreground'}"
									>{badge.title}</span
								>
								{#if badge.unlockedAt}
									<span class="text-highlight shrink-0 text-xs"
										>{unlockedLabel(badge.unlockedAt)}</span
									>
								{/if}
							</span>
							<span class="text-muted-foreground text-xs">{badge.description}</span>
							{#if !badge.unlockedAt}
								<Progress
									value={Math.min(100, Math.round((badge.value / badge.goal) * 100))}
									class="mt-1 h-1.5"
									aria-label={`${badge.title} progress`}
								/>
								<span class="text-muted-foreground text-xs tabular-nums">{badge.progressLabel}</span
								>
							{/if}
						</span>
					{/snippet}
					{#if badge.sessionId}
						<a
							href={`/train/history/${badge.sessionId}`}
							class="hover:bg-muted/50 flex items-start gap-3 p-3 transition-colors"
							>{@render body()}</a
						>
					{:else}
						<div class="flex items-start gap-3 p-3">{@render body()}</div>
					{/if}
				{/each}
			</ListGroup>
		{/each}
	</main>

	{#snippet pending()}<AppLoading label="Loading achievements" />{/snippet}

	{#snippet failed(error)}
		<div class="text-destructive p-4 text-sm">Could not load achievements: {String(error)}</div>
	{/snippet}
</svelte:boundary>
