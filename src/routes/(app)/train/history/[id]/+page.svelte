<script lang="ts">
	import AppLoading from '$lib/components/AppLoading.svelte';
	import { page } from '$app/state';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import CheckCircleIcon from '@lucide/svelte/icons/circle-check';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import ShareIcon from '@lucide/svelte/icons/share-2';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import { getWorkoutSessionDetailData } from '$lib/features/workouts/workouts.remote';
	import { buildWorkoutShareText } from '$lib/domain/workout-summary';

	const session = $derived(await getWorkoutSessionDetailData(page.params.id!));
	const duration = $derived(
		session?.endedAt
			? Math.max(1, Math.round((session.endedAt - session.startedAt) / 60_000))
			: null
	);
	let shareMessage = $state('');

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
						><p class="text-2xl font-semibold tabular-nums">
							{(session.volumeG / 1000).toFixed(0)}
						</p>
						<p class="text-muted-foreground text-xs">kg volume</p></Card.Content
					></Card.Root
				>
			</div>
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
									<DumbbellIcon /><Card.Title class="text-base">{exercise.name}</Card.Title>
								</div>
								<Badge variant="secondary">{exercise.sets.length} sets</Badge>
							</div>
							{#if exercise.originalName}
								<Card.Description>
									Replaced {exercise.originalName}{exercise.substitutionReason
										? ` · ${exercise.substitutionReason}`
										: ''}
								</Card.Description>
							{:else if exercise.isSkipped === 1}
								<Card.Description>
									Skipped{exercise.skipReason
										? ` · ${exercise.skipReason.replaceAll('_', ' ')}`
										: ''}
								</Card.Description>
							{/if}
						</Card.Header>
						<Card.Content class="flex flex-col gap-2">
							{#each exercise.sets as set}
								<div class="flex items-center justify-between gap-3 text-sm">
									<span class="text-muted-foreground capitalize">{set.type} {set.position + 1}</span
									>
									<div class="text-right">
										<p class="font-medium tabular-nums">
											{((set.displayWeightG ?? 0) / 1000).toFixed(1)} kg × {set.reps}{set.rir !==
											null
												? ` · ${set.rir} RIR`
												: ''}
										</p>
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
