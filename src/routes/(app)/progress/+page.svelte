<script lang="ts">
	import { formatDuration } from '$lib/domain/duration';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import BarChart from '$lib/components/charts/BarChart.svelte';
	import BarChart3Icon from '@lucide/svelte/icons/bar-chart-3';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import { SvelteDate } from 'svelte/reactivity';
	import { Badge } from '$lib/components/ui/badge';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import {
		getMuscleSetStatsData,
		getPersonalRecordsData,
		getTrainingInsightsData,
		getWorkoutHistoryData
	} from '$lib/features/workouts/workouts.remote';
	import InsightsCard from '$lib/components/progress/InsightsCard.svelte';
	// One await for all of the page's queries: they load in parallel and resolve together.
	const [sessions, records, muscleStats, insights] = $derived(
		await Promise.all([
			getWorkoutHistoryData(),
			getPersonalRecordsData(),
			getMuscleSetStatsData(),
			getTrainingInsightsData()
		])
	);
	const volume = $derived(sessions.reduce((total, session) => total + session.volumeG, 0));
	const sets = $derived(sessions.reduce((total, session) => total + session.setCount, 0));
	const best = $derived(
		sessions.reduce<(typeof sessions)[number] | null>(
			(current, session) => (!current || session.volumeG > current.volumeG ? session : current),
			null
		)
	);
	const sessionsLast28Days = $derived(
		sessions.filter((session) => session.startedAt >= Date.now() - 28 * 86_400_000).length
	);
	const weeklyVolume = $derived.by(() => {
		const weeks = Array.from({ length: 8 }, (_, index) => {
			const date = new SvelteDate();
			date.setHours(0, 0, 0, 0);
			date.setDate(date.getDate() - ((date.getDay() + 6) % 7) - (7 - index) * 7);
			return {
				startsAt: date.getTime(),
				label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
				volumeKg: 0,
				sessions: 0
			};
		});
		for (const session of sessions) {
			const week = weeks.find(
				(item) =>
					session.startedAt >= item.startsAt && session.startedAt < item.startsAt + 604_800_000
			);
			if (week) {
				week.volumeKg += Math.round(session.volumeG / 1000);
				week.sessions += 1;
			}
		}
		return weeks;
	});
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">PROGRESS</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Your work, visible</h1>
			<p class="text-muted-foreground text-sm">
				Training consistency and volume from completed sessions.
			</p>
		</header>
		{#if sessions.length}<div class="grid grid-cols-2 gap-3">
				<Card.Root size="sm"
					><Card.Header
						><Card.Description>Sessions</Card.Description><Card.Title class="text-3xl tabular-nums"
							>{sessions.length}</Card.Title
						></Card.Header
					></Card.Root
				><Card.Root size="sm"
					><Card.Header
						><Card.Description>Working sets</Card.Description><Card.Title
							class="text-3xl tabular-nums">{sets}</Card.Title
						></Card.Header
					></Card.Root
				>
			</div>
			<InsightsCard {insights} />
			<Card.Root>
				<Card.Header>
					<Card.Title>Consistency</Card.Title>
					<Card.Description>Your recent training rhythm</Card.Description>
				</Card.Header>
				<Card.Content class="grid grid-cols-2 gap-3">
					<div class="bg-muted/50 rounded-xl p-3">
						<p class="text-2xl font-semibold tabular-nums">{sessionsLast28Days}</p>
						<p class="text-muted-foreground text-xs">sessions · 28 days</p>
					</div>
					<div class="bg-muted/50 rounded-xl p-3">
						<p class="text-2xl font-semibold tabular-nums">
							{weeklyVolume.filter((week) => week.sessions > 0).length}/8
						</p>
						<p class="text-muted-foreground text-xs">active weeks</p>
					</div>
				</Card.Content>
			</Card.Root>
			<Card.Root
				><Card.Header
					><Card.Title>Recorded volume</Card.Title><Card.Description
						>Across all completed sessions</Card.Description
					></Card.Header
				><Card.Content
					><p class="text-4xl font-semibold tabular-nums">
						{(volume / 1000).toFixed(0)} <span class="text-muted-foreground text-lg">kg</span>
					</p></Card.Content
				></Card.Root
			>
			<Card.Root>
				<Card.Header>
					<Card.Title>8-week volume</Card.Title>
					<Card.Description>Completed training load by week</Card.Description>
				</Card.Header>
				<Card.Content>
					<BarChart
						bars={weeklyVolume.map((week) => ({
							label: week.label,
							value: week.volumeKg,
							detail: `${week.sessions} ${week.sessions === 1 ? 'session' : 'sessions'}`
						}))}
						valueName="week volume"
						formatValue={(value) => `${value.toLocaleString()} kg`}
					/>
				</Card.Content>
			</Card.Root>
			{#if muscleStats.length}
				<Card.Root>
					<Card.Header>
						<Card.Title>Muscle volume</Card.Title>
						<Card.Description>Weighted working sets from your exercise map</Card.Description>
					</Card.Header>
					<Card.Content class="flex flex-col gap-3">
						{#each muscleStats as muscle}
							<div class="flex items-center justify-between gap-3 text-sm">
								<span class="font-medium">{muscle.name}</span>
								<div class="text-right tabular-nums">
									<p>{muscle.sets7.toFixed(1)} sets · 7d</p>
									<p class="text-muted-foreground text-xs">{muscle.sets30.toFixed(1)} · 30d</p>
								</div>
							</div>
						{/each}
					</Card.Content>
				</Card.Root>
			{/if}
			{#if best}<Card.Root
					><Card.Header
						><div class="flex items-center gap-3">
							<div
								class="bg-secondary text-secondary-foreground flex size-10 items-center justify-center rounded-xl"
							>
								<TrophyIcon />
							</div>
							<div>
								<Card.Title class="text-base">Highest-volume session</Card.Title><Card.Description
									>{best.name}</Card.Description
								>
							</div>
						</div></Card.Header
					><Card.Content
						><p class="text-muted-foreground text-sm">
							{(best.volumeG / 1000).toFixed(0)} kg across {best.setCount} sets
						</p></Card.Content
					></Card.Root
				>{/if}
			{#if records.length}
				<Card.Root>
					<Card.Header>
						<Card.Title>Records</Card.Title>
						<Card.Description
							>Estimated one-rep max from sets of 12 reps or fewer, the most reps for bodyweight
							exercises, the least assistance for assisted ones, or the longest unbroken hold for
							timed exercises</Card.Description
						>
					</Card.Header>
					<Card.Content class="flex flex-col gap-3">
						{#each records.slice(0, 8) as record}
							<a
								href={`/progress/${record.exerciseId}`}
								class="hover:bg-muted/50 flex items-center justify-between gap-3 rounded-lg p-2 text-sm transition-colors"
							>
								<span class="truncate font-medium">{record.name}</span>
								<div class="ml-auto text-right tabular-nums">
									{#if record.measure === 'duration'}
										<p>{formatDuration(record.maxDurationSeconds)} longest</p>
										{#if record.maxWeightG > 0}
											<p class="text-muted-foreground text-xs">
												Best load {(record.maxWeightG / 1000).toFixed(1)} kg
											</p>
										{/if}
									{:else if record.assisted && record.leastAssistanceG !== null}
										<p>
											{record.leastAssistanceG === 0
												? 'No assistance'
												: `${(record.leastAssistanceG / 1000).toFixed(1)} kg assist`}
											× {record.repsAtLeastAssistance}
										</p>
										<p class="text-muted-foreground text-xs">Least assistance</p>
									{:else if record.maxWeightG === 0}
										<p>{record.maxReps} reps best set</p>
										<p class="text-muted-foreground text-xs">Bodyweight</p>
									{:else}
										<p>{(record.estimated1rmG / 1000).toFixed(1)} kg e1RM</p>
										{#if record.sides && record.sides.left > 0 && record.sides.right > 0}
											<!-- One side at a time: how far apart the sides are. -->
											<p class="text-muted-foreground text-xs">
												R {(record.sides.right / 1000).toFixed(1)} · L {(
													record.sides.left / 1000
												).toFixed(1)} kg e1RM
											</p>
										{:else}
											<p class="text-muted-foreground text-xs">
												Best load {(record.maxWeightG / 1000).toFixed(1)} kg
											</p>
										{/if}
									{/if}
								</div>
								<ChevronRightIcon class="text-muted-foreground" />
							</a>
						{/each}
					</Card.Content>
				</Card.Root>
			{/if}
		{:else}<Empty.Root class="border-border border"
				><Empty.Header
					><Empty.Media variant="icon"><BarChart3Icon /></Empty.Media><Empty.Title
						>Progress starts with one completed workout</Empty.Title
					><Empty.Description
						>Finish a session and Ascend will turn the record into useful trend data.</Empty.Description
					></Empty.Header
				></Empty.Root
			>{/if}
	</main>
	{#snippet pending()}<AppLoading label="Loading progress" />{/snippet}
</svelte:boundary>
