<script lang="ts">
	import BarChart3Icon from '@lucide/svelte/icons/bar-chart-3';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import { Badge } from '$lib/components/ui/badge';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import { getWorkoutHistoryData } from '$lib/features/workouts/workouts.remote';
	const sessions = $derived(await getWorkoutHistoryData());
	const volume = $derived(sessions.reduce((total, session) => total + session.volumeG, 0));
	const sets = $derived(sessions.reduce((total, session) => total + session.setCount, 0));
	const best = $derived(
		sessions.reduce<(typeof sessions)[number] | null>(
			(current, session) => (!current || session.volumeG > current.volumeG ? session : current),
			null
		)
	);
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
			>{#if best}<Card.Root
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
				>{/if}{:else}<Empty.Root class="border-border border"
				><Empty.Header
					><Empty.Media variant="icon"><BarChart3Icon /></Empty.Media><Empty.Title
						>Progress starts with one completed workout</Empty.Title
					><Empty.Description
						>Finish a session and Ascend will turn the record into useful trend data.</Empty.Description
					></Empty.Header
				></Empty.Root
			>{/if}
	</main>
	{#snippet pending()}<div class="text-muted-foreground p-4 text-sm">
			Loading progress…
		</div>{/snippet}
</svelte:boundary>
