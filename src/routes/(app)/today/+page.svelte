<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CalendarPlusIcon from '@lucide/svelte/icons/calendar-plus';
	import Clock3Icon from '@lucide/svelte/icons/clock-3';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import ScaleIcon from '@lucide/svelte/icons/scale';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import AscendLogo from '$lib/components/brand/AscendLogo.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import { Progress } from '$lib/components/ui/progress';
	import { Separator } from '$lib/components/ui/separator';
	import HomeWorkoutCard from '$lib/components/workout/HomeWorkoutCard.svelte';
	import { buildOfflineTodayView } from '$lib/domain/offline-workout';
	import { whenLabel } from '$lib/domain/schedule';
	import InsightsCard from '$lib/components/progress/InsightsCard.svelte';
	import LevelCard from '$lib/components/achievements/LevelCard.svelte';
	import HabitTracker from '$lib/components/habits/HabitTracker.svelte';
	import { offlineWorkout } from '$lib/client/offline/workoutSync.svelte';
	import { getAchievementsData } from '$lib/features/achievements/achievements.remote';
	import { browserTimeZone } from '$lib/features/achievements/time-zone';
	import { getTodayData, getTrainingInsightsData } from '$lib/features/workouts/workouts.remote';

	// One await for all of the page's queries: they load in parallel and resolve together.
	const [todayResult, insights, achievements] = $derived(
		await Promise.all([
			getTodayData().then(
				(value) => ({ reachable: true as const, value }),
				() => ({ reachable: false as const, value: null })
			),
			getTrainingInsightsData().catch(() => []),
			getAchievementsData(browserTimeZone()).catch(() => null)
		])
	);
	const activeWorkout = $derived(
		offlineWorkout.resolveActiveSummary(
			todayResult.value?.activeWorkout ?? null,
			todayResult.reachable
		)
	);
	const today = $derived(
		todayResult.value
			? { ...todayResult.value, activeWorkout }
			: buildOfflineTodayView(offlineWorkout.starterPack, activeWorkout)
	);

	$effect(() => {
		if (todayResult.reachable) {
			void offlineWorkout.refreshStarterPack();
		}
	});

	const greeting = $derived.by(() => {
		const hour = new Date().getHours();
		if (hour < 12) return 'Good morning';
		if (hour < 18) return 'Good afternoon';
		return 'Good evening';
	});

	const dateLabel = $derived(
		new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
	);

	const lastSessionLabel = $derived.by(() => {
		if (!today.lastSession?.endedAt) return null;
		const days = Math.max(0, Math.round((Date.now() - today.lastSession.endedAt) / 86400000));
		return days === 0
			? 'trained today'
			: days === 1
				? 'trained yesterday'
				: `trained ${days} days ago`;
	});
</script>

<svelte:boundary>
	<main class="relative isolate flex flex-col gap-5 overflow-hidden px-4 pt-6 pb-6">
		<div
			class="bg-primary/15 pointer-events-none absolute -top-20 -right-24 -z-10 size-64 rounded-full blur-3xl"
		></div>

		<header class="flex items-end justify-between gap-4">
			<div class="flex flex-col gap-1">
				<Badge variant="outline">TODAY</Badge>
				<h1 class="text-3xl font-semibold tracking-tight">{greeting}</h1>
				<p class="text-muted-foreground text-sm">{dateLabel}</p>
			</div>
			<AscendLogo class="text-foreground h-11 w-auto shrink-0" />
		</header>

		<div>
			{#if today.activeWorkout}
				<Card.Root>
					<Card.Header>
						<div class="flex items-center justify-between gap-3">
							<Card.Title
								>{today.activeWorkout.kind === 'home'
									? 'Home workout in progress'
									: 'Workout in progress'}</Card.Title
							>
							<Badge>Active</Badge>
						</div>
						<Card.Description>
							Started {new Date(today.activeWorkout.startedAt).toLocaleTimeString([], {
								hour: 'numeric',
								minute: '2-digit'
							})}
						</Card.Description>
					</Card.Header>
					<Card.Footer>
						<Button href="/train/active" class="w-full">
							<DumbbellIcon data-icon="inline-start" />
							Resume workout
							<ArrowRightIcon data-icon="inline-end" />
						</Button>
					</Card.Footer>
				</Card.Root>
			{:else if today.plan && today.restDay}
				<Card.Root>
					<Card.Header>
						<div class="flex items-center justify-between gap-3">
							<Card.Description class="font-medium uppercase">{today.plan.name}</Card.Description>
							<Badge variant="secondary"><MoonIcon />Rest day</Badge>
						</div>
						<Card.Title class="text-2xl tracking-tight">Nothing scheduled today</Card.Title>
						<Card.Description>
							Next: {today.restDay.title
								? `${today.restDay.name} · ${today.restDay.title}`
								: today.restDay.name}
							{whenLabel(today.restDay.weekday, today.restDay.daysAway)}
						</Card.Description>
					</Card.Header>
					{#if lastSessionLabel}
						<Card.Content>
							<div class="text-muted-foreground flex items-center gap-2 text-sm">
								<Clock3Icon />
								<span>You {lastSessionLabel}</span>
							</div>
						</Card.Content>
					{/if}
					<Card.Footer>
						<Button href="/train" variant="outline" class="w-full">
							Train anyway
							<ArrowRightIcon data-icon="inline-end" />
						</Button>
					</Card.Footer>
				</Card.Root>
			{:else if today.plan && today.nextDay}
				<Card.Root>
					<Card.Header>
						<div class="flex items-center justify-between gap-3">
							<Card.Description class="font-medium uppercase">{today.plan.name}</Card.Description>
							<Badge variant="secondary">Up next</Badge>
						</div>
						<Card.Title class="text-2xl tracking-tight"
							>{today.nextDay.title ?? today.nextDay.name}</Card.Title
						>
						<Card.Description>{today.nextDay.exerciseCount} exercises</Card.Description>
					</Card.Header>
					<Card.Content>
						{#if lastSessionLabel}
							<div class="text-muted-foreground flex items-center gap-2 text-sm">
								<Clock3Icon />
								<span>You {lastSessionLabel}</span>
							</div>
						{/if}
					</Card.Content>
					<Card.Footer>
						<Button href="/train/active" class="w-full">
							Start workout
							<ArrowRightIcon data-icon="inline-end" />
						</Button>
					</Card.Footer>
				</Card.Root>
			{:else}
				<Empty.Root class="border-border bg-card border">
					<Empty.Header>
						<Empty.Media variant="icon"><CalendarPlusIcon /></Empty.Media>
						<Empty.Title>Your next workout starts with a plan</Empty.Title>
						<Empty.Description
							>Create a plan from your coach's program, then Ascend will keep your next session
							ready.</Empty.Description
						>
					</Empty.Header>
					<Empty.Content>
						<Button href="/train/plans">
							Create a plan
							<ArrowRightIcon data-icon="inline-end" />
						</Button>
					</Empty.Content>
				</Empty.Root>
			{/if}
		</div>

		{#if !today.activeWorkout}
			<HomeWorkoutCard
				last={today.lastHomeWorkout}
				offDay={!today.plan || Boolean(today.restDay)}
			/>
		{/if}

		<svelte:boundary>
			<HabitTracker compact />
			{#snippet pending()}{/snippet}
			{#snippet failed()}
				<Button href="/habits" variant="outline">Open habits</Button>
			{/snippet}
		</svelte:boundary>

		{#if achievements}
			<LevelCard level={achievements.level} streak={achievements.streak} href="/achievements" />
		{/if}

		<InsightsCard {insights} limit={2} title="Lately" moreHref="/progress" />

		<div class="grid grid-cols-2 gap-3">
			<Card.Root size="sm">
				<Card.Header>
					<Card.Description>Body weight</Card.Description>
					<Card.Title class="text-2xl tabular-nums">
						{#if today.body.latest}{(today.body.latest.weightG / 1000).toFixed(1)} kg{:else}—{/if}
					</Card.Title>
				</Card.Header>
				<Card.Content>
					{#if today.body.avg7}
						<p class="text-muted-foreground text-xs">
							7-day avg {(today.body.avg7 / 1000).toFixed(1)} kg
						</p>
					{:else}
						<Button href="/body" variant="ghost" size="sm">Log weight</Button>
					{/if}
				</Card.Content>
			</Card.Root>

			<Card.Root size="sm">
				<Card.Header>
					<Card.Description>Protein</Card.Description>
					<Card.Title class="text-2xl tabular-nums"
						>{(today.nutrition.totals.proteinX10 / 10).toFixed(0)} g</Card.Title
					>
				</Card.Header>
				<Card.Content class="flex flex-col gap-2">
					<p class="text-muted-foreground text-xs">
						{today.nutrition.totals.calories} kcal today
					</p>
					{#if today.nutrition.target?.proteinX10}
						<Progress
							value={Math.min(
								100,
								Math.round(
									(today.nutrition.totals.proteinX10 / today.nutrition.target.proteinX10) * 100
								)
							)}
							aria-label="Protein target progress"
						/>
						<p class="text-muted-foreground text-xs">
							{Math.round(
								(today.nutrition.totals.proteinX10 / today.nutrition.target.proteinX10) * 100
							)}% of protein target
						</p>
					{/if}
				</Card.Content>
			</Card.Root>
		</div>

		<div>
			<Card.Root size="sm">
				<Card.Header><Card.Title class="text-base">At a glance</Card.Title></Card.Header>
				<Card.Content class="flex flex-col gap-3">
					<div class="flex items-center gap-3 text-sm">
						<div
							class="bg-secondary text-secondary-foreground flex size-9 items-center justify-center rounded-xl"
						>
							<ScaleIcon />
						</div>
						<div class="flex flex-col gap-0.5">
							<span class="font-medium"
								>{today.body.goal ? today.body.goal.name : 'No body goal set'}</span
							>
							<span class="text-muted-foreground text-xs">
								{today.body.goal
									? `Target ${(today.body.goal.targetValue / 1000).toFixed(1)} ${today.body.goal.unit}`
									: 'Set one from Goals when you are ready.'}
							</span>
						</div>
					</div>
					<Separator />
					<Button href="/body" variant="ghost" class="justify-between"
						>Open body metrics <ArrowRightIcon data-icon="inline-end" /></Button
					>
				</Card.Content>
			</Card.Root>
		</div>
	</main>

	{#snippet pending()}
		<AppLoading label="Loading your day" />
	{/snippet}

	{#snippet failed(error)}
		<div class="text-destructive p-4 text-sm">Could not load today: {String(error)}</div>
	{/snippet}
</svelte:boundary>
