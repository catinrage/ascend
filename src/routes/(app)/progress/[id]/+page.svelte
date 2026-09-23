<script lang="ts">
	import AppLoading from '$lib/components/AppLoading.svelte';
	import { page } from '$app/state';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import { LineChart } from 'layerchart';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Chart from '$lib/components/ui/chart';
	import * as Empty from '$lib/components/ui/empty';
	import { getExerciseProgressData } from '$lib/features/workouts/workouts.remote';

	const progress = $derived(await getExerciseProgressData(page.params.id!));
	const chartConfig = {
		estimated1rmKg: { label: 'Estimated 1RM (kg)', color: 'var(--chart-2)' }
	} satisfies Chart.ChartConfig;
	const strengthTrend = $derived(
		progress
			? progress.sessions
					.slice()
					.reverse()
					.map((session) => ({
						label: new Date(session.startedAt).toLocaleDateString(undefined, {
							month: 'short',
							day: 'numeric'
						}),
						estimated1rmKg: Math.max(0, ...session.sets.map((set) => set.estimated1rmG ?? 0)) / 1000
					}))
					.filter((point) => point.estimated1rmKg > 0)
			: []
	);
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<Button href="/progress" variant="ghost" size="sm" class="self-start">
			<ArrowLeftIcon data-icon="inline-start" />Progress
		</Button>
		{#if progress}
			<header class="flex flex-col gap-1">
				<Badge variant="outline">EXERCISE HISTORY</Badge>
				<h1 class="text-3xl font-semibold tracking-tight">{progress.exercise.name}</h1>
				<p class="text-muted-foreground text-sm capitalize">
					{progress.exercise.loadType.replaceAll('_', ' ')} · {progress.sessions.length} sessions
				</p>
			</header>
			{#if strengthTrend.length > 1}
				<Card.Root>
					<Card.Header>
						<Card.Title>Strength trend</Card.Title>
						<Card.Description>Best estimated one-rep max in each session</Card.Description>
					</Card.Header>
					<Card.Content>
						<Chart.Container config={chartConfig} class="min-h-56 w-full">
							<LineChart
								data={strengthTrend}
								x="label"
								y="estimated1rmKg"
								axis="x"
								series={[
									{
										key: 'estimated1rmKg',
										label: chartConfig.estimated1rmKg.label,
										color: chartConfig.estimated1rmKg.color
									}
								]}
							>
								{#snippet tooltip()}<Chart.Tooltip />{/snippet}
							</LineChart>
						</Chart.Container>
					</Card.Content>
				</Card.Root>
			{/if}
			<div class="flex flex-col gap-3">
				{#each progress.sessions as session}
					<Card.Root size="sm">
						<Card.Header>
							<div class="flex items-center justify-between gap-3">
								<div>
									<Card.Title class="text-base">{session.name}</Card.Title>
									<Card.Description
										>{new Date(session.startedAt).toLocaleDateString()}</Card.Description
									>
								</div>
								<Badge variant="secondary">{session.sets.length} sets</Badge>
							</div>
						</Card.Header>
						<Card.Content class="flex flex-col gap-2">
							{#each session.sets as set}
								<div class="flex items-center justify-between gap-3 text-sm">
									<span class="text-muted-foreground capitalize">{set.type} {set.position + 1}</span
									>
									<span class="font-medium tabular-nums">
										{((set.displayWeightG ?? 0) / 1000).toFixed(1)} kg × {set.reps}{set.rir !== null
											? ` · ${set.rir} RIR`
											: ''}
									</span>
								</div>
							{/each}
						</Card.Content>
					</Card.Root>
				{:else}
					<Empty.Root class="border-border border">
						<Empty.Header>
							<Empty.Media variant="icon"><DumbbellIcon /></Empty.Media>
							<Empty.Title>No completed sets yet</Empty.Title>
							<Empty.Description
								>Log this exercise in a workout to build its timeline.</Empty.Description
							>
						</Empty.Header>
					</Empty.Root>
				{/each}
			</div>
		{:else}
			<Empty.Root class="border-border border">
				<Empty.Header>
					<Empty.Title>Exercise not found</Empty.Title>
					<Empty.Description>It may have been removed from the library.</Empty.Description>
				</Empty.Header>
			</Empty.Root>
		{/if}
	</main>
	{#snippet pending()}<AppLoading label="Loading exercise history" />{/snippet}
</svelte:boundary>
