<script lang="ts">
	import { page } from '$app/state';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import BarChart from '$lib/components/charts/BarChart.svelte';
	import TrendChart from '$lib/components/charts/TrendChart.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { isAssisted } from '$lib/domain/assisted';
	import { formatDuration } from '$lib/domain/duration';
	import { analyzeExerciseProgress } from '$lib/domain/exercise-history';
	import { equipmentLabel, loadTypeLabel } from '$lib/domain/exercise-labels';
	import { setLabel } from '$lib/domain/set-label';
	import { getExerciseProgressData } from '$lib/features/workouts/workouts.remote';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import SlidersHorizontalIcon from '@lucide/svelte/icons/sliders-horizontal';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import { cn } from '$lib/utils';

	const progress = $derived(await getExerciseProgressData(page.params.id!));
	const analyzed = $derived(progress ? analyzeExerciseProgress(progress) : null);

	let selectedMetricId = $state('');
	let rangeLimit = $state<'10' | '25' | 'all'>('all');

	const activeChart = $derived.by(() => {
		if (!analyzed || analyzed.charts.length === 0) return null;
		return analyzed.charts.find((chart) => chart.id === selectedMetricId) ?? analyzed.charts[0];
	});

	const visiblePoints = $derived.by(() => {
		if (!activeChart) return [];
		if (rangeLimit === '10') return activeChart.points.slice(-10);
		if (rangeLimit === '25') return activeChart.points.slice(-25);
		return activeChart.points;
	});

	$effect(() => {
		// Reset metric/range cleanly when navigating between exercises.
		void page.params.id;
		selectedMetricId = '';
		rangeLimit = 'all';
	});

	function formatRelativeDate(timestamp: number): string {
		const now = new Date();
		const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
		const target = new Date(timestamp);
		const targetStart = new Date(
			target.getFullYear(),
			target.getMonth(),
			target.getDate()
		).getTime();
		const diffDays = Math.round((todayStart - targetStart) / 86_400_000);
		if (diffDays === 0) return 'today';
		if (diffDays === 1) return 'yesterday';
		if (diffDays > 1 && diffDays < 14) return `${diffDays}d ago`;
		return target.toLocaleDateString(undefined, {
			month: 'short',
			day: 'numeric',
			year: 'numeric'
		});
	}

	function formatSessionDate(timestamp: number): string {
		return new Date(timestamp).toLocaleDateString(undefined, {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			year: 'numeric'
		});
	}

	function formatBarValue(value: number, unit: string, decimals: number): string {
		return `${decimals === 0 ? Math.round(value).toLocaleString() : value.toFixed(decimals)} ${unit}`;
	}

	function plateLabel(configuration: string | null): string | null {
		if (!configuration) return null;
		try {
			const plates = JSON.parse(configuration) as number[];
			if (!Array.isArray(plates)) return null;
			return plates.length
				? `Each side ${plates.map((plate) => `${(plate / 1000).toFixed(2)} kg`).join(' + ')}`
				: 'Bar only';
		} catch {
			return null;
		}
	}

	function setTypePill(type: string): string | null {
		if (type === 'drop') return 'Drop';
		if (type === 'failure') return 'Failure';
		if (type === 'amrap') return 'AMRAP';
		if (type === 'rest_pause') return 'Rest-pause';
		return null;
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<div class="flex items-center justify-between gap-2">
			<Button href="/progress" variant="ghost" size="sm" class="-ml-2">
				<ArrowLeftIcon data-icon="inline-start" />Progress
			</Button>
			{#if analyzed}
				<Button href={`/exercises/${analyzed.exercise.id}`} variant="ghost" size="sm">
					<SlidersHorizontalIcon data-icon="inline-start" />Setup & cues
				</Button>
			{/if}
		</div>

		{#if analyzed}
			<header class="flex flex-col gap-2">
				<div class="flex flex-wrap gap-1.5">
					<Badge variant="outline">EXERCISE HISTORY</Badge>
					{#each analyzed.exercise.primaryMuscles.slice(0, 2) as muscle (muscle)}
						<Badge variant="secondary">{muscle}</Badge>
					{/each}
					{#if equipmentLabel(analyzed.exercise.equipmentCategory)}
						<Badge variant="secondary">{equipmentLabel(analyzed.exercise.equipmentCategory)}</Badge>
					{/if}
				</div>
				<h1 class="text-3xl leading-tight font-semibold tracking-tight">
					{analyzed.exercise.name}
				</h1>
				<p class="text-muted-foreground text-sm tabular-nums">
					{loadTypeLabel(analyzed.exercise.loadType)} · {analyzed.sessions.length}
					{analyzed.sessions.length === 1 ? 'session' : 'sessions'} · {analyzed.totalWorkingSets} working
					{analyzed.totalWorkingSets === 1 ? 'set' : 'sets'}{#if analyzed.lastTrainedAt}
						· Last trained {formatRelativeDate(analyzed.lastTrainedAt)}{/if}
				</p>
			</header>

			{#if analyzed.sessions.length}
				<section class="grid grid-cols-2 gap-3" aria-label="Personal highlights">
					{#each analyzed.highlights as tile (tile.label)}
						<Card.Root size="sm">
							<Card.Header class="gap-1">
								<Card.Description>{tile.label}</Card.Description>
								<Card.Title class="text-2xl tracking-tight tabular-nums">{tile.value}</Card.Title>
								<p class="text-muted-foreground text-xs">{tile.sublabel}</p>
							</Card.Header>
						</Card.Root>
					{/each}
				</section>

				{#if analyzed.sideBalance}
					{@const balance = analyzed.sideBalance}
					<Card.Root size="sm">
						<Card.Header class="gap-1">
							<div class="flex items-center justify-between gap-2">
								<Card.Title class="text-base">Side balance</Card.Title>
								<Badge variant="secondary" class="tabular-nums">
									{balance.symmetryPercent}% match
								</Badge>
							</div>
							<Card.Description>{balance.note}</Card.Description>
						</Card.Header>
						<Card.Content class="grid grid-cols-2 gap-2 text-sm tabular-nums">
							<div class="bg-muted/40 rounded-xl p-2.5">
								<p class="text-muted-foreground text-xs">Right side best</p>
								<p class="font-semibold">{balance.rightValueLabel}</p>
							</div>
							<div class="bg-muted/40 rounded-xl p-2.5">
								<p class="text-muted-foreground text-xs">Left side best</p>
								<p class="font-semibold">{balance.leftValueLabel}</p>
							</div>
						</Card.Content>
					</Card.Root>
				{/if}

				{#if activeChart}
					<Card.Root>
						<Card.Header class="gap-3">
							<div>
								<Card.Title>Progress charts</Card.Title>
								<Card.Description>{activeChart.description}</Card.Description>
							</div>
							<ToggleGroup.Root
								type="single"
								variant="outline"
								size="sm"
								class="w-full"
								bind:value={
									() => activeChart.id,
									(value) => {
										if (value) selectedMetricId = value;
									}
								}
								aria-label="Chart metric"
							>
								{#each analyzed.charts as chart (chart.id)}
									<ToggleGroup.Item value={chart.id} class="flex-1 text-xs">
										{chart.label}
									</ToggleGroup.Item>
								{/each}
							</ToggleGroup.Root>
							{#if activeChart.points.length > 10}
								<ToggleGroup.Root
									type="single"
									variant="outline"
									size="sm"
									class="self-start"
									bind:value={
										() => rangeLimit,
										(value) => {
											if (value === '10' || value === '25' || value === 'all') {
												rangeLimit = value;
											}
										}
									}
									aria-label="Chart range"
								>
									<ToggleGroup.Item value="10">Last 10</ToggleGroup.Item>
									<ToggleGroup.Item value="25">Last 25</ToggleGroup.Item>
									<ToggleGroup.Item value="all">All</ToggleGroup.Item>
								</ToggleGroup.Root>
							{/if}
						</Card.Header>
						<Card.Content>
							{#if activeChart.kind === 'bar'}
								{#if visiblePoints.length > 0}
									<BarChart
										bars={visiblePoints.map((point) => ({
											label: point.label,
											value: point.value,
											detail: point.detail
										}))}
										valueName={activeChart.label}
										formatValue={(value) =>
											formatBarValue(value, activeChart.unit, activeChart.decimals)}
									/>
								{:else}
									<p class="text-muted-foreground py-6 text-center text-sm">
										No working data logged for this metric yet.
									</p>
								{/if}
							{:else if visiblePoints.length >= 2}
								<TrendChart
									points={visiblePoints}
									valueName={activeChart.label}
									trendName={visiblePoints.some((p) => p.trend != null)
										? '3-session avg'
										: undefined}
									unit={activeChart.unit}
									decimals={activeChart.decimals}
								/>
							{:else if visiblePoints.length === 1}
								<div
									class="bg-muted/35 flex flex-col items-center justify-center gap-1 rounded-xl px-4 py-8 text-center"
								>
									<p class="text-muted-foreground text-xs">{visiblePoints[0].label}</p>
									<p class="text-3xl font-semibold tracking-tight tabular-nums">
										{visiblePoints[0].value.toFixed(activeChart.decimals)}
										{activeChart.unit}
									</p>
									<p class="text-muted-foreground mt-1 text-xs">
										Log one more session to draw your trend curve.
									</p>
								</div>
							{:else}
								<p class="text-muted-foreground py-6 text-center text-sm">
									No working data logged for this metric yet.
								</p>
							{/if}
						</Card.Content>
					</Card.Root>
				{/if}

				<section class="flex flex-col gap-3" aria-label="Session history">
					<div class="px-1">
						<h2 class="text-lg font-semibold tracking-tight">Session history</h2>
						<p class="text-muted-foreground text-xs">
							Every set logged across {analyzed.sessions.length}
							{analyzed.sessions.length === 1 ? 'workout' : 'workouts'}.
						</p>
					</div>

					{#each analyzed.sessions as session (session.id)}
						<Card.Root size="sm">
							<Card.Header class="gap-2">
								<a
									href={`/train/history/${session.id}`}
									class="group -mx-1 flex items-start justify-between gap-3 rounded-lg px-1 transition-colors"
								>
									<div class="min-w-0">
										<Card.Title class="group-hover:text-primary text-base transition-colors">
											{formatSessionDate(session.startedAt)}
										</Card.Title>
										<Card.Description class="truncate">
											{session.name}{#if session.kind === 'home'}
												· Home{/if}
										</Card.Description>
									</div>
									<ChevronRightIcon
										class="text-muted-foreground group-hover:text-foreground mt-0.5 size-4 shrink-0 transition-colors"
									/>
								</a>

								<div class="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
									<Badge variant="secondary">
										{session.workingSetCount}
										{session.workingSetCount === 1 ? 'set' : 'sets'}{#if session.warmupSetCount > 0}
											· +{session.warmupSetCount} warm-up{/if}
									</Badge>
									{#if analyzed.mode === 'loaded' && session.volumeG > 0}
										<Badge variant="outline">
											{Math.round(session.volumeG / 1000).toLocaleString()} kg vol
										</Badge>
									{:else if analyzed.mode === 'timed' && session.totalDurationSeconds > 0}
										<Badge variant="outline">
											{formatDuration(session.totalDurationSeconds)} total
										</Badge>
									{:else if session.totalReps > 0}
										<Badge variant="outline">{session.totalReps} total reps</Badge>
									{/if}
									{#if session.delta}
										<Badge
											variant="outline"
											class={cn(
												session.delta.positive
													? 'border-primary/40 bg-primary/10 text-primary'
													: 'text-muted-foreground'
											)}
										>
											{session.delta.label}
										</Badge>
									{/if}
									{#if session.recordCount > 0}
										<Badge
											variant="outline"
											class="border-highlight/40 bg-highlight/10 text-highlight gap-1"
										>
											<TrophyIcon class="size-3" />
											{session.recordCount === 1 ? 'PR' : `${session.recordCount} PRs`}
										</Badge>
									{/if}
								</div>
							</Card.Header>

							<Card.Content class="flex flex-col gap-1.5 pt-0">
								{#each session.sets as set (set.id)}
									{@const isWarmup = set.type === 'warmup'}
									{@const hasPr = set.records.length > 0}
									{@const isTop = session.topSetId === set.id && session.workingSetCount > 1}
									{@const typeTag = setTypePill(set.type)}
									{@const plates = plateLabel(set.plateConfigurationJson)}
									<div
										class={cn(
											'flex flex-col gap-1 rounded-xl px-3 py-2 text-sm',
											isWarmup ? 'bg-muted/15 text-muted-foreground' : 'bg-muted/35',
											hasPr && 'bg-highlight/5 ring-highlight/40 ring-1'
										)}
									>
										<div class="flex items-center justify-between gap-2.5">
											<div class="flex min-w-0 items-center gap-2.5">
												<span
													class={cn(
														'flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums',
														isWarmup
															? 'bg-muted/60 text-muted-foreground'
															: hasPr
																? 'bg-highlight/20 text-highlight'
																: 'bg-background/80 text-foreground'
													)}
												>
													{isWarmup ? 'W' : set.workingNumber}
												</span>
												<div class="flex min-w-0 flex-wrap items-center gap-1.5">
													<span
														class={cn('tabular-nums', isWarmup ? 'font-medium' : 'font-semibold')}
													>
														{setLabel({
															...set,
															assisted: set.loadType ? isAssisted(set.loadType) : analyzed.assisted
														})}
													</span>
													{#if typeTag}
														<Badge variant="outline" class="h-4.5 px-1.5 text-[10px]">
															{typeTag}
														</Badge>
													{/if}
													{#if isTop && analyzed.mode === 'loaded' && set.estimated1rmG}
														<span class="text-muted-foreground text-[11px] tabular-nums">
															~{(set.estimated1rmG / 1000).toFixed(1)} 1RM
														</span>
													{/if}
												</div>
											</div>
											<div class="flex shrink-0 items-center gap-1.5 text-xs tabular-nums">
												{#if set.rir !== null}
													<span
														class="text-muted-foreground bg-background/60 rounded-md px-1.5 py-0.5"
													>
														{set.rir} RIR
													</span>
												{:else if set.rpeX10 !== null}
													<span
														class="text-muted-foreground bg-background/60 rounded-md px-1.5 py-0.5"
													>
														RPE {(set.rpeX10 / 10).toFixed(1)}
													</span>
												{/if}
											</div>
										</div>
										{#if hasPr || plates || set.notes}
											<div class="flex flex-wrap items-center gap-x-2 gap-y-1 pl-8.5 text-xs">
												{#each set.records as record (record.label)}
													<span class="text-highlight inline-flex items-center gap-1 font-medium">
														<TrophyIcon class="size-3" />{record.label}
													</span>
												{/each}
												{#if plates}
													<span class="text-muted-foreground">{plates}</span>
												{/if}
												{#if set.notes}
													<span class="text-muted-foreground italic">{set.notes}</span>
												{/if}
											</div>
										{/if}
									</div>
								{/each}
							</Card.Content>
						</Card.Root>
					{/each}
				</section>
			{:else}
				<Empty.Root class="border-border border">
					<Empty.Header>
						<Empty.Media variant="icon"><DumbbellIcon /></Empty.Media>
						<Empty.Title>No completed sets yet</Empty.Title>
						<Empty.Description>
							Log this exercise in a workout to build its complete history, PRs and charts.
						</Empty.Description>
					</Empty.Header>
				</Empty.Root>
			{/if}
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
