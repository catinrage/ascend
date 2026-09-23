<script lang="ts">
	import { goto } from '$app/navigation';
	import CalendarPlusIcon from '@lucide/svelte/icons/calendar-plus';
	import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
	import HistoryIcon from '@lucide/svelte/icons/history';
	import PlayIcon from '@lucide/svelte/icons/play';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import ListGroup from '$lib/components/list/ListGroup.svelte';
	import ListRow from '$lib/components/list/ListRow.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import { Spinner } from '$lib/components/ui/spinner';
	import { getTrainOverview } from '$lib/features/training/training.remote';
	import { startActiveWorkout } from '$lib/features/workouts/workouts.remote';

	const data = $derived(await getTrainOverview());

	let startingDayId = $state<string | null>(null);
	let message = $state('');

	async function start(planDayId: string) {
		startingDayId = planDayId;
		message = '';
		try {
			await startActiveWorkout({ planDayId });
			await goto('/train/active');
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not start the workout.';
		} finally {
			startingDayId = null;
		}
	}

	function minutesSince(timestamp: number) {
		const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60_000));
		return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-6 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">TRAIN</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">
				{data.overview?.plan.name ?? 'Training'}
			</h1>
			<p class="text-muted-foreground text-sm">
				{data.overview
					? 'Pick the day you are training. The next one in order is marked.'
					: 'Add the plan from your coach to start logging workouts.'}
			</p>
		</header>

		{#if data.activeWorkout}
			<Card.Root class="border-primary/40">
				<Card.Header>
					<Card.Title>Workout in progress</Card.Title>
					<Card.Description
						>Started {minutesSince(data.activeWorkout.startedAt)} ago.</Card.Description
					>
				</Card.Header>
				<Card.Footer>
					<Button href="/train/active" class="w-full"
						><PlayIcon data-icon="inline-start" />Resume workout</Button
					>
				</Card.Footer>
			</Card.Root>
		{/if}

		{#if data.overview}
			<ListGroup title="Training days">
				{#each data.overview.days as day (day.id)}
					<ListRow
						label={day.title ? `${day.name} · ${day.title}` : day.name}
						description={day.exerciseCount === 0
							? 'No exercises yet'
							: `${day.exerciseCount} ${day.exerciseCount === 1 ? 'exercise' : 'exercises'}`}
						icon={ClipboardListIcon}
						tone={day.id === data.nextDayId ? 'primary' : 'default'}
					>
						{#snippet control()}
							{#if day.id === data.nextDayId}<Badge>Next</Badge>{/if}
							<Button
								size="sm"
								variant={day.id === data.nextDayId ? 'default' : 'outline'}
								disabled={Boolean(data.activeWorkout) ||
									startingDayId !== null ||
									day.exerciseCount === 0}
								onclick={() => start(day.id)}
							>
								{#if startingDayId === day.id}<Spinner data-icon="inline-start" />{/if}Start
							</Button>
						{/snippet}
					</ListRow>
				{/each}
			</ListGroup>
			{#if message}<p class="text-destructive -mt-4 px-1 text-sm">{message}</p>{/if}
		{:else}
			<Empty.Root class="border-border border">
				<Empty.Header>
					<Empty.Media variant="icon"><CalendarPlusIcon /></Empty.Media>
					<Empty.Title>No current plan</Empty.Title>
					<Empty.Description>Enter your coach's program day by day.</Empty.Description>
				</Empty.Header>
				<Empty.Content>
					<Button href="/train/plans">Add a plan</Button>
				</Empty.Content>
			</Empty.Root>
		{/if}

		<ListGroup title="More">
			<ListRow
				href="/train/plans"
				icon={ClipboardListIcon}
				label="Plans"
				description={data.overview
					? `Edit ${data.overview.plan.name} or add the next one`
					: 'Create your first plan'}
			/>
			<ListRow
				href="/train/history"
				icon={HistoryIcon}
				label="History"
				description="Every workout exactly as you logged it"
			/>
		</ListGroup>
	</main>

	{#snippet pending()}
		<AppLoading label="Loading training" />
	{/snippet}
</svelte:boundary>
