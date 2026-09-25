<script lang="ts">
	import AppLoading from '$lib/components/AppLoading.svelte';
	import CalendarDaysIcon from '@lucide/svelte/icons/calendar-days';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import HouseIcon from '@lucide/svelte/icons/house';
	import { Badge } from '$lib/components/ui/badge';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { getWorkoutHistoryData } from '$lib/features/workouts/workouts.remote';

	const all = $derived(await getWorkoutHistoryData());
	let kind = $state<'' | 'gym' | 'home'>('');
	// The filter only shows once there are both gym and home workouts to tell apart.
	const mixed = $derived(new Set(all.map((session) => session.kind)).size > 1);
	const history = $derived(kind ? all.filter((session) => session.kind === kind) : all);
	function duration(startedAt: number, endedAt: number | null): string {
		if (!endedAt) return '—';
		const minutes = Math.max(1, Math.round((endedAt - startedAt) / 60000));
		return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">TRAINING</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">History</h1>
			<p class="text-muted-foreground text-sm">
				Every completed workout, exactly as you logged it.
			</p>
		</header>
		{#if mixed}
			<ToggleGroup.Root
				type="single"
				variant="outline"
				size="sm"
				class="w-full"
				bind:value={
					() => kind,
					(value) => {
						// Tapping the selected option shows everything again.
						kind = value === 'gym' || value === 'home' ? value : '';
					}
				}
				aria-label="Workout type"
			>
				<ToggleGroup.Item value="" class="flex-1">All</ToggleGroup.Item>
				<ToggleGroup.Item value="gym" class="flex-1">Gym</ToggleGroup.Item>
				<ToggleGroup.Item value="home" class="flex-1">Home</ToggleGroup.Item>
			</ToggleGroup.Root>
		{/if}
		{#if history.length}
			<Card.Root>
				<Card.Header
					><Card.Title
						>{kind === 'home'
							? 'Home workouts'
							: kind === 'gym'
								? 'Gym workouts'
								: 'Completed sessions'}</Card.Title
					><Card.Description
						>{history.length} recent {history.length === 1
							? 'workout'
							: 'workouts'}</Card.Description
					></Card.Header
				>
				<Card.Content class="p-0"
					><ol class="divide-border divide-y">
						{#each history as session}<li>
								<a href={`/train/history/${session.id}`} class="flex items-center gap-3 px-6 py-4">
									<div
										class="bg-secondary text-secondary-foreground flex size-10 shrink-0 items-center justify-center rounded-xl"
									>
										{#if session.kind === 'home'}<HouseIcon />{:else}<DumbbellIcon />{/if}
									</div>
									<div class="min-w-0 flex-1">
										<p class="truncate font-medium">{session.name}</p>
										<p class="text-muted-foreground text-xs">
											{new Date(session.endedAt ?? session.startedAt).toLocaleDateString(
												undefined,
												{
													month: 'short',
													day: 'numeric'
												}
											)} · {duration(session.startedAt, session.endedAt)}
										</p>
										{#if session.kind === 'home' && session.exerciseNames.length}
											<p class="text-muted-foreground truncate text-xs">
												{session.exerciseNames.join(', ')}
											</p>
										{/if}
									</div>
									<div class="text-right text-xs tabular-nums">
										<p>{session.setCount} sets</p>
										<p class="text-muted-foreground">
											{session.kind === 'home' && session.volumeG === 0
												? `${session.exerciseNames.length} ${session.exerciseNames.length === 1 ? 'exercise' : 'exercises'}`
												: `${(session.volumeG / 1000).toFixed(0)} kg`}
										</p>
									</div>
									<ChevronRightIcon class="text-muted-foreground" />
								</a>
							</li>{/each}
					</ol></Card.Content
				>
			</Card.Root>
		{:else}
			<Empty.Root class="border-border border"
				><Empty.Header
					><Empty.Media variant="icon"><CalendarDaysIcon /></Empty.Media><Empty.Title
						>Your completed workouts will appear here</Empty.Title
					><Empty.Description
						>Finish an active session to preserve its sets, duration, and total volume.</Empty.Description
					></Empty.Header
				></Empty.Root
			>
		{/if}
	</main>
	{#snippet pending()}<AppLoading label="Loading history" />{/snippet}
</svelte:boundary>
