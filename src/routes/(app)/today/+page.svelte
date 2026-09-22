<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { getTodayData } from '$lib/features/workouts/workouts.remote';

	const today = $derived(await getTodayData());

	const greeting = $derived.by(() => {
		const h = new Date().getHours();
		if (h < 12) return 'Good morning';
		if (h < 18) return 'Good afternoon';
		return 'Good evening';
	});

	const dateLabel = $derived(
		new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
	);
</script>

<svelte:boundary>
	<div class="flex flex-col gap-4 p-4">
		<header class="flex flex-col gap-1">
			<h1 class="text-xl font-semibold">{greeting}</h1>
			<p class="text-muted-foreground text-sm">{dateLabel}</p>
		</header>

		{#if today.activeWorkout}
			<Card.Root>
				<Card.Header>
					<Card.Title>Workout in progress</Card.Title>
				</Card.Header>
				<Card.Content class="flex flex-col gap-4">
					<p class="text-muted-foreground text-sm">
						Started {new Date(today.activeWorkout.startedAt).toLocaleTimeString()}
					</p>
					<Button href="/train/active" class="w-full">Resume Workout</Button>
				</Card.Content>
			</Card.Root>
		{:else if today.plan && today.nextDay}
			<Card.Root>
				<Card.Header>
					<Card.Description class="font-semibold tracking-widest uppercase">
						{today.plan.name}
					</Card.Description>
					<Card.Title class="text-2xl">{today.nextDay.title ?? today.nextDay.name}</Card.Title>
					<Card.Description>{today.nextDay.exerciseCount} exercises</Card.Description>
				</Card.Header>
				<Card.Content class="flex flex-col gap-4">
					{#if today.lastSession?.endedAt}
						<p class="text-muted-foreground text-xs">
							Last trained {Math.max(
								0,
								Math.round((Date.now() - today.lastSession.endedAt) / 86400000)
							)} days ago
						</p>
					{/if}
					<Button href="/train/active" class="w-full">Start Workout</Button>
				</Card.Content>
			</Card.Root>
		{:else}
			<Card.Root>
				<Card.Header>
					<Card.Title>No active plan</Card.Title>
				</Card.Header>
				<Card.Content class="flex flex-col gap-4">
					<p class="text-muted-foreground text-sm">
						Create your coach's plan under Train → Plans to see today's workout here.
					</p>
					<Button href="/train" class="w-full">Open Train</Button>
				</Card.Content>
			</Card.Root>
		{/if}

		<Card.Root>
			<Card.Header>
				<Card.Title>Body weight</Card.Title>
			</Card.Header>
			<Card.Content class="flex flex-col gap-1">
				{#if today.body.latest}
					<p class="text-3xl font-bold tabular-nums">
						{(today.body.latest.weightG / 1000).toFixed(1)} kg
					</p>
					{#if today.body.avg7}
						<p class="text-muted-foreground text-sm">
							7-day avg {(today.body.avg7 / 1000).toFixed(1)} kg
						</p>
					{/if}
					{#if today.body.goal}
						<p class="text-muted-foreground text-sm">
							Goal {(today.body.goal.targetValue / 1000).toFixed(1)}
							{today.body.goal.unit}
						</p>
					{/if}
				{:else}
					<p class="text-muted-foreground text-sm">No weigh-ins yet.</p>
					<Button href="/body" variant="secondary" class="mt-3 w-full">Log weight</Button>
				{/if}
			</Card.Content>
		</Card.Root>

		{#if today.lastSession}
			<Card.Root>
				<Card.Header><Card.Title>Last session</Card.Title></Card.Header>
				<Card.Content>
					<p class="text-muted-foreground text-sm">
						{new Date(today.lastSession.endedAt ?? Date.now()).toLocaleDateString()}
					</p>
				</Card.Content>
			</Card.Root>
		{/if}

		<Card.Root>
			<Card.Header><Card.Title>Today's nutrition</Card.Title></Card.Header>
			<Card.Content class="flex flex-col gap-1">
				<p class="text-sm tabular-nums">
					{today.nutrition.totals.calories} kcal
					{#if today.nutrition.target?.calories}
						<span class="text-muted-foreground">/ {today.nutrition.target.calories}</span>
					{/if}
				</p>
				<p class="text-muted-foreground text-sm tabular-nums">
					{(today.nutrition.totals.proteinX10 / 10).toFixed(0)} g protein
				</p>
			</Card.Content>
		</Card.Root>
	</div>

	{#snippet pending()}
		<div class="text-muted-foreground p-4 text-sm">Loading today…</div>
	{/snippet}

	{#snippet failed(error)}
		<div class="text-destructive p-4 text-sm">Failed to load: {String(error)}</div>
	{/snippet}
</svelte:boundary>
