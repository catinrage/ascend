<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { goto } from '$app/navigation';
	import CalendarCheckIcon from '@lucide/svelte/icons/calendar-check';
	import CalendarPlusIcon from '@lucide/svelte/icons/calendar-plus';
	import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
	import CloudOffIcon from '@lucide/svelte/icons/cloud-off';
	import HistoryIcon from '@lucide/svelte/icons/history';
	import PlayIcon from '@lucide/svelte/icons/play';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import ListGroup from '$lib/components/list/ListGroup.svelte';
	import ListRow from '$lib/components/list/ListRow.svelte';
	import * as Alert from '$lib/components/ui/alert';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import { Spinner } from '$lib/components/ui/spinner';
	import HomeWorkoutCard from '$lib/components/workout/HomeWorkoutCard.svelte';
	import { buildOfflineTrainOverview } from '$lib/domain/offline-workout';
	import { WEEKDAY_NAMES, whenLabel } from '$lib/domain/schedule';
	import { offlineWorkout } from '$lib/client/offline/workoutSync.svelte';
	import { getTrainOverview } from '$lib/features/training/training.remote';

	const serverResult = $derived(
		await getTrainOverview().then(
			(value) => ({ reachable: true as const, value }),
			() => ({ reachable: false as const, value: null })
		)
	);
	const activeWorkout = $derived(
		offlineWorkout.resolveActiveSummary(
			serverResult.value?.activeWorkout ?? null,
			serverResult.reachable
		)
	);
	const data = $derived(
		serverResult.value
			? { ...serverResult.value, activeWorkout }
			: buildOfflineTrainOverview(offlineWorkout.starterPack, activeWorkout)
	);
	const weekly = $derived(data.overview?.plan.scheduleMode === 'weekly');
	// On a rest day the next scheduled session is marked instead of today's.
	const markedDayId = $derived(data.nextDayId ?? data.restDay?.id ?? null);

	$effect(() => {
		if (serverResult.reachable) {
			void offlineWorkout.refreshStarterPack();
		}
	});

	function dayDescription(day: { exerciseCount: number; weekday: number | null }) {
		const exercises =
			day.exerciseCount === 0
				? 'No exercises yet'
				: `${day.exerciseCount} ${day.exerciseCount === 1 ? 'exercise' : 'exercises'}`;
		if (!weekly) return exercises;
		return `${day.weekday === null ? 'Not scheduled' : WEEKDAY_NAMES[day.weekday]} · ${exercises}`;
	}

	let startingDayId = $state<string | null>(null);
	let message = $state('');

	async function start(planDayId: string) {
		startingDayId = planDayId;
		message = '';
		try {
			await offlineWorkout.startGymWorkout(planDayId);
			await goto('/train/active');
		} catch (error) {
			message = errorMessage(error, 'Could not start the workout.');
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
				{#if !data.overview}
					Add the plan from your coach to start logging workouts.
				{:else if data.restDay}
					Rest day today. Next is {data.restDay.name}
					{whenLabel(data.restDay.weekday, data.restDay.daysAway)}; you can still start any day.
				{:else if weekly}
					Today's day from your weekly schedule is marked. You can start any day.
				{:else}
					Pick the day you are training. The next one in order is marked.
				{/if}
			</p>
		</header>

		{#if offlineWorkout.pendingFinishCount > 0}
			<Alert.Root>
				<CloudOffIcon />
				<Alert.Description>
					Workout finished and saved on this device. It will appear in History automatically once
					connection returns.
				</Alert.Description>
			</Alert.Root>
		{/if}

		{#if data.activeWorkout}
			<Card.Root class="border-primary/40">
				<Card.Header>
					<Card.Title
						>{data.activeWorkout.kind === 'home'
							? 'Home workout in progress'
							: 'Workout in progress'}</Card.Title
					>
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
						description={dayDescription(day)}
						icon={ClipboardListIcon}
						tone={day.id === markedDayId ? 'primary' : 'default'}
					>
						{#snippet control()}
							{#if day.id === data.nextDayId}<Badge>{weekly ? 'Today' : 'Next'}</Badge
								>{:else if day.id === data.restDay?.id}<Badge variant="secondary">Next</Badge>{/if}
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

		<HomeWorkoutCard
			last={data.lastHomeWorkout}
			offDay={!data.overview || Boolean(data.restDay)}
			disabled={Boolean(data.activeWorkout)}
		/>

		<ListGroup title="More">
			{#if data.overview}
				<ListRow
					href="/calendar"
					icon={CalendarCheckIcon}
					label="Schedule"
					description={weekly
						? 'Fixed weekdays for each training day'
						: 'In order, one after another · set fixed weekdays'}
				/>
			{/if}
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
				description="Every gym and home workout exactly as you logged it"
			/>
		</ListGroup>
	</main>

	{#snippet pending()}
		<AppLoading label="Loading training" />
	{/snippet}
</svelte:boundary>
