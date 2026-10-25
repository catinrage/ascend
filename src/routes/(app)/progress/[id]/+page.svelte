<script lang="ts">
	import AppLoading from '$lib/components/AppLoading.svelte';
	import TrendChart from '$lib/components/charts/TrendChart.svelte';
	import { page } from '$app/state';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import { longestBout } from '$lib/domain/set-entry';
	import { isAssisted } from '$lib/domain/assisted';
	import { loadTypeLabel } from '$lib/domain/exercise-labels';
	import { setLabel } from '$lib/domain/set-label';
	import { getExerciseProgressData } from '$lib/features/workouts/workouts.remote';

	const progress = $derived(await getExerciseProgressData(page.params.id!));
	const timed = $derived(progress?.exercise.measure === 'duration');
	// Assisted exercises log the weight that helps, so progress is that weight going down.
	const assisted = $derived(!timed && isAssisted(progress?.exercise.loadType));
	// Rep exercises never done with a load (dead bugs, knee push-ups) have no 1RM to estimate.
	const unloaded = $derived(
		!timed &&
			!assisted &&
			(progress?.sessions ?? []).every((session) =>
				session.sets.every((set) => !set.displayWeightG)
			)
	);
	/** Reps done without a pause: the biggest part of a rest-paused set. */
	const unbrokenReps = (set: { reps: number | null; bouts: number[] | null }) =>
		set.bouts?.length ? Math.max(...set.bouts) : (set.reps ?? 0);
	/** The least assistance in a session's working sets, in kg. */
	const leastAssistance = (sets: { type: string; displayWeightG: number | null }[]) => {
		const working = sets.filter((set) => set.type !== 'warmup');
		return (
			Math.min(...(working.length ? working : sets).map((set) => set.displayWeightG ?? 0)) / 1000
		);
	};
	// Rep exercises trend by best estimated 1RM (kg), or by the most unbroken reps when never
	// loaded; assisted ones by the least assistance (kg); timed ones by the longest unbroken
	// hold (s).
	const trend = $derived(
		progress && assisted
			? progress.sessions
					.slice()
					.reverse()
					.map((session) => ({
						label: new Date(session.startedAt).toLocaleDateString(undefined, {
							month: 'short',
							day: 'numeric'
						}),
						value: leastAssistance(session.sets)
					}))
			: progress
				? progress.sessions
						.slice()
						.reverse()
						.map((session) => ({
							label: new Date(session.startedAt).toLocaleDateString(undefined, {
								month: 'short',
								day: 'numeric'
							}),
							value: timed
								? Math.max(0, ...session.sets.map(longestBout))
								: unloaded
									? Math.max(0, ...session.sets.map(unbrokenReps))
									: Math.max(0, ...session.sets.map((set) => set.estimated1rmG ?? 0)) / 1000
						}))
						.filter((point) => point.value > 0)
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
					{loadTypeLabel(progress.exercise.loadType)} · {progress.sessions.length} sessions
				</p>
			</header>
			{#if trend.length > 1}
				<Card.Root>
					<Card.Header>
						<Card.Title
							>{timed
								? 'Time trend'
								: assisted
									? 'Assistance trend'
									: unloaded
										? 'Rep trend'
										: 'Strength trend'}</Card.Title
						>
						<Card.Description
							>{timed
								? 'Longest unbroken hold in each session'
								: assisted
									? 'Least assistance in each session: lower means stronger'
									: unloaded
										? 'Most reps in one unbroken set in each session'
										: 'Best estimated one-rep max in each session'}</Card.Description
						>
					</Card.Header>
					<Card.Content>
						{#if timed}
							<TrendChart points={trend} valueName="Longest hold" unit="s" decimals={0} />
						{:else if assisted}
							<TrendChart points={trend} valueName="Least assistance" unit="kg" />
						{:else if unloaded}
							<TrendChart points={trend} valueName="Most reps" unit="reps" decimals={0} />
						{:else}
							<TrendChart points={trend} valueName="Best estimated 1RM" unit="kg" />
						{/if}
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
										{setLabel({ ...set, assisted })}{set.rir !== null ? ` · ${set.rir} RIR` : ''}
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
