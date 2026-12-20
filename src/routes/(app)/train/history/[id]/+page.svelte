<script lang="ts">
	import AppLoading from '$lib/components/AppLoading.svelte';
	import { page } from '$app/state';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import CheckCircleIcon from '@lucide/svelte/icons/circle-check';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import ShareIcon from '@lucide/svelte/icons/share-2';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import BadgeMark from '$lib/components/achievements/BadgeMark.svelte';
	import { getSessionRewardsData } from '$lib/features/achievements/achievements.remote';
	import { browserTimeZone } from '$lib/features/achievements/time-zone';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import { getWorkoutSessionDetailData } from '$lib/features/workouts/workouts.remote';
	import { satisfactionLabel } from '$lib/domain/satisfaction';
	import { isAssisted } from '$lib/domain/assisted';
	import { setLabel, targetLabel } from '$lib/domain/set-label';
	import { buildWorkoutShareText } from '$lib/domain/workout-summary';

	const [session, rewards] = $derived(
		await Promise.all([
			getWorkoutSessionDetailData(page.params.id!),
			getSessionRewardsData({ sessionId: page.params.id!, timeZone: browserTimeZone() }).catch(
				() => null
			)
		])
	);
	const duration = $derived(
		session?.endedAt
			? Math.max(1, Math.round((session.endedAt - session.startedAt) / 60_000))
			: null
	);
	// Bodyweight home workouts move no load, so they count exercises instead of volume.
	const showExerciseCount = $derived(session?.kind === 'home' && session.volumeG === 0);
	// Bests beaten in this workout, against every workout before it.
	const newRecords = $derived(
		(session?.exercises ?? []).flatMap((exercise) =>
			exercise.sets.flatMap((set) =>
				set.records.map((record) => ({
					exercise: exercise.name,
					label: record.label,
					set: setLabel({
						...set,
						assisted: set.loadType ? isAssisted(set.loadType) : isAssisted(exercise.loadType)
					})
				}))
			)
		)
	);
	let shareMessage = $state('');
	const warmupLabel = $derived.by(() => {
		if (!session?.warmupEndedAt) return null;
		if (!session.warmupStartedAt) return 'Warm-up skipped';
		const minutes = Math.max(
			1,
			Math.round((session.warmupEndedAt - session.warmupStartedAt) / 60_000)
		);
		return `${minutes} min warm-up`;
	});

	async function shareWorkout() {
		if (!session) return;
		const text = buildWorkoutShareText({
			...session,
			durationMinutes: duration
		});
		shareMessage = '';
		try {
			if (navigator.share) {
				await navigator.share({ title: `${session.name} · Ascend`, text });
				shareMessage = 'Workout shared.';
			} else {
				await navigator.clipboard.writeText(text);
				shareMessage = 'Workout summary copied.';
			}
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return;
			shareMessage = 'Could not share this workout.';
		}
	}

	function plateLabel(configuration: string | null) {
		if (!configuration) return null;
		try {
			const plates = JSON.parse(configuration) as number[];
			return plates.length
				? `Each side ${plates.map((plate) => `${(plate / 1000).toFixed(2)} kg`).join(' + ')}`
				: 'Bar only';
		} catch {
			return null;
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4 print:p-0">
		<Button href="/train/history" variant="ghost" size="sm" class="self-start print:hidden">
			<ArrowLeftIcon data-icon="inline-start" />History
		</Button>
		{#if session}
			<header class="flex flex-col gap-1">
				<Badge
					>{session.status === 'completed'
						? 'WORKOUT COMPLETE'
						: session.status.toUpperCase()}</Badge
				>
				<h1 class="text-3xl font-semibold tracking-tight">{session.name}</h1>
				<p class="text-muted-foreground text-sm">
					{new Date(session.startedAt).toLocaleDateString(undefined, {
						weekday: 'long',
						month: 'long',
						day: 'numeric'
					})}{session.planName ? ` · ${session.planName}` : ''}
				</p>
			</header>
			<div class="grid grid-cols-2 gap-2 print:hidden">
				<Button variant="outline" onclick={shareWorkout}>
					<ShareIcon data-icon="inline-start" />Share summary
				</Button>
				<Button variant="outline" onclick={() => window.print()}>
					<PrinterIcon data-icon="inline-start" />Print
				</Button>
			</div>
			{#if shareMessage}<p class="text-muted-foreground text-center text-sm print:hidden">
					{shareMessage}
				</p>{/if}
			<div class="grid grid-cols-3 gap-2">
				<Card.Root size="sm"
					><Card.Content class="py-4 text-center"
						><p class="text-2xl font-semibold tabular-nums">{duration ?? '—'}</p>
						<p class="text-muted-foreground text-xs">minutes</p></Card.Content
					></Card.Root
				>
				<Card.Root size="sm"
					><Card.Content class="py-4 text-center"
						><p class="text-2xl font-semibold tabular-nums">{session.setCount}</p>
						<p class="text-muted-foreground text-xs">sets</p></Card.Content
					></Card.Root
				>
				<Card.Root size="sm"
					><Card.Content class="py-4 text-center"
						>{#if showExerciseCount}<p class="text-2xl font-semibold tabular-nums">
								{session.exercises.filter((exercise) => exercise.sets.length > 0).length}
							</p>
							<p class="text-muted-foreground text-xs">exercises</p>{:else}<p
								class="text-2xl font-semibold tabular-nums"
							>
								{(session.volumeG / 1000).toFixed(0)}
							</p>
							<p class="text-muted-foreground text-xs">kg volume</p>{/if}</Card.Content
					></Card.Root
				>
			</div>
			{#if newRecords.length}
				<Card.Root size="sm" class="border-highlight/40">
					<Card.Header>
						<Card.Title class="flex items-center gap-2 text-base"
							><TrophyIcon class="text-highlight size-4" />{newRecords.length === 1
								? 'New record'
								: `${newRecords.length} new records`}</Card.Title
						>
					</Card.Header>
					<Card.Content class="flex flex-col gap-2">
						{#each newRecords as record, index (index)}
							<div class="flex items-start justify-between gap-3 text-sm">
								<div class="flex min-w-0 flex-col">
									<span class="font-medium">{record.exercise}</span>
									<span class="text-muted-foreground text-xs">{record.label}</span>
								</div>
								<span class="shrink-0 text-right tabular-nums">{record.set}</span>
							</div>
						{/each}
					</Card.Content>
				</Card.Root>
			{/if}
			{#if rewards}
				<Card.Root
					size="sm"
					class={rewards.badges.length || rewards.levelUp ? 'border-highlight/40' : ''}
				>
					<Card.Header>
						<div class="flex items-center justify-between gap-3">
							<Card.Title class="flex items-center gap-2 text-base"
								><SparklesIcon class="text-highlight size-4" />+{rewards.xp} XP</Card.Title
							>
							{#if rewards.levelUp}<Badge>Level {rewards.levelUp}!</Badge>{/if}
						</div>
						{#if !rewards.badges.length}
							<Card.Description>
								<a href="/achievements" class="underline-offset-4 hover:underline"
									>See your achievements</a
								>
							</Card.Description>
						{/if}
					</Card.Header>
					{#if rewards.badges.length}
						<Card.Content class="flex flex-col gap-3">
							{#each rewards.badges as badge (badge.id)}
								<a href="/achievements" class="flex items-center gap-3">
									<BadgeMark icon={badge.icon} unlocked />
									<span class="flex min-w-0 flex-col">
										<span class="text-sm font-medium">{badge.title}</span>
										<span class="text-muted-foreground text-xs">{badge.description}</span>
									</span>
								</a>
							{/each}
						</Card.Content>
					{/if}
				</Card.Root>
			{/if}
			{#if session.satisfaction || session.reflection || warmupLabel}
				<Card.Root size="sm">
					<Card.Header>
						<Card.Title class="text-base">How it went</Card.Title>
						{#if satisfactionLabel(session.satisfaction)}
							<Card.Description class="text-foreground text-lg font-semibold"
								>{satisfactionLabel(session.satisfaction)}</Card.Description
							>
						{/if}
					</Card.Header>
					<Card.Content class="flex flex-col gap-2">
						{#if session.reflection}<p class="text-sm whitespace-pre-wrap">
								{session.reflection}
							</p>{/if}
						{#if warmupLabel}<div><Badge variant="secondary">{warmupLabel}</Badge></div>{/if}
					</Card.Content>
				</Card.Root>
			{/if}
			{#if session.energyBefore || session.energyAfter || session.difficulty || session.painLevel || session.bodyWeightG || session.sleepHours || session.soreness || session.motivation || session.notes}
				<Card.Root size="sm">
					<Card.Header>
						<Card.Title class="text-base">Session context</Card.Title>
						<Card.Description>Your check-in before training.</Card.Description>
					</Card.Header>
					<Card.Content class="flex flex-col gap-3">
						<div class="flex flex-wrap gap-2">
							{#if session.energyBefore}<Badge variant="secondary"
									>Energy {session.energyBefore}/5</Badge
								>{/if}
							{#if session.energyAfter}<Badge variant="secondary"
									>After {session.energyAfter}/5</Badge
								>{/if}
							{#if session.difficulty}<Badge variant="secondary"
									>Difficulty {session.difficulty}/5</Badge
								>{/if}
							{#if session.painLevel}<Badge variant="secondary" class="capitalize"
									>{session.painLevel} pain</Badge
								>{/if}
							{#if session.bodyWeightG}<Badge variant="secondary"
									>{(session.bodyWeightG / 1000).toFixed(1)} kg</Badge
								>{/if}
							{#if session.soreness}<Badge variant="secondary">Soreness {session.soreness}/5</Badge
								>{/if}
							{#if session.motivation}<Badge variant="secondary">Drive {session.motivation}/5</Badge
								>{/if}
							{#if session.sleepHours}<Badge variant="secondary">{session.sleepHours}h sleep</Badge
								>{/if}
						</div>
						{#if session.notes}<p class="text-muted-foreground text-sm">{session.notes}</p>{/if}
					</Card.Content>
				</Card.Root>
			{/if}
			<div class="flex flex-col gap-3">
				{#each session.exercises as exercise}
					<Card.Root size="sm">
						<Card.Header>
							<div class="flex items-center justify-between gap-3">
								<div class="flex items-center gap-2">
									<DumbbellIcon /><Card.Title class="text-base"
										><a
											href={`/progress/${exercise.exerciseId}`}
											class="hover:text-primary flex items-center gap-1"
											>{exercise.name}<ChevronRightIcon
												class="text-muted-foreground size-4 print:hidden"
												aria-hidden="true"
											/></a
										></Card.Title
									>
								</div>
								<Badge
									variant="secondary"
									class={exercise.target &&
									!exercise.continuedBy &&
									exercise.isSkipped !== 1 &&
									exercise.sets.length < exercise.target.setCount
										? 'text-warning'
										: ''}
									>{exercise.target && !exercise.continuedBy
										? `${exercise.sets.length} of ${exercise.target.setCount} sets`
										: `${exercise.sets.length} ${exercise.sets.length === 1 ? 'set' : 'sets'}`}</Badge
								>
							</div>
							<Card.Description class="flex flex-col gap-0.5">
								{#if exercise.isSkipped === 1}
									<span
										>Skipped{exercise.skipReason
											? ` · ${exercise.skipReason.replaceAll('_', ' ')}`
											: ''}</span
									>
								{/if}
								{#if !exercise.planned && session.trainingPlanDayId}
									<span>Added on the day · not in the plan</span>
								{/if}
								{#if exercise.originalName}
									<span
										>Instead of {exercise.originalName}{exercise.substitutionReason
											? ` · ${exercise.substitutionReason}`
											: ''}</span
									>
								{/if}
								{#if exercise.continuedBy}<span>Switched to {exercise.continuedBy}</span>{/if}
								{#if exercise.target}
									<span class="tabular-nums"
										>Plan {targetLabel(exercise.target)}{exercise.target.targetRir !== null
											? ` · RIR ${exercise.target.targetRir}`
											: ''}</span
									>
								{/if}
							</Card.Description>
						</Card.Header>
						<Card.Content class="flex flex-col gap-2">
							{#each exercise.sets as set}
								<div class="flex items-center justify-between gap-3 text-sm">
									<span class="text-muted-foreground capitalize">{set.type} {set.position + 1}</span
									>
									<div class="text-right">
										<p class="font-medium tabular-nums">
											{setLabel({
												...set,
												assisted: set.loadType
													? isAssisted(set.loadType)
													: isAssisted(exercise.loadType)
											})}{set.rir !== null ? ` · ${set.rir} RIR` : ''}
										</p>
										{#each set.records as record (record.label)}
											<p class="text-highlight flex items-center justify-end gap-1 text-xs">
												<TrophyIcon class="size-3" />{record.label}
											</p>
										{/each}
										{#if set.targetMet === false}
											<p class="text-warning text-xs">Below the plan</p>
										{/if}
										{#if plateLabel(set.plateConfigurationJson)}
											<p class="text-muted-foreground text-xs">
												{plateLabel(set.plateConfigurationJson)}
											</p>
										{/if}
									</div>
								</div>
							{:else}
								<p class="text-muted-foreground text-sm">No sets were logged.</p>
							{/each}
						</Card.Content>
					</Card.Root>
				{/each}
			</div>
			{#if session.status === 'completed'}
				<div class="text-muted-foreground flex items-center justify-center gap-2 py-2 text-sm">
					<CheckCircleIcon />Saved safely in your history
				</div>
			{/if}
		{:else}
			<Empty.Root class="border-border border">
				<Empty.Header
					><Empty.Title>Workout not found</Empty.Title><Empty.Description
						>This session may have been removed during a restore.</Empty.Description
					></Empty.Header
				>
				<Empty.Content><Button href="/train/history">Back to history</Button></Empty.Content>
			</Empty.Root>
		{/if}
	</main>
	{#snippet pending()}<AppLoading label="Loading workout summary" />{/snippet}
</svelte:boundary>
