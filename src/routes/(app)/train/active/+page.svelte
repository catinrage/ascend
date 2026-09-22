<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import PlayIcon from '@lucide/svelte/icons/play';
	import TimerIcon from '@lucide/svelte/icons/timer';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import { Spinner } from '$lib/components/ui/spinner';
	import WorkoutExerciseCard from '$lib/components/WorkoutExerciseCard.svelte';
	import {
		extendTimer,
		formatClock,
		remainingMs,
		startTimer,
		type TimerState
	} from '$lib/domain/timer';
	import {
		finishWorkout,
		getActiveWorkoutDetailData,
		logSet,
		startActiveWorkout,
		toggleExerciseSkipped
	} from '$lib/features/workouts/workouts.remote';

	const workout = $derived(await getActiveWorkoutDetailData());
	const restTimerStorageKey = 'ascend:rest-timer';
	let busy = $state(false);
	let message = $state('');
	let restTimer = $state<TimerState | null>(null);
	let now = $state(Date.now());
	const restRemaining = $derived(restTimer ? remainingMs(restTimer, now) : 0);
	const sessionElapsed = $derived(workout ? now - workout.startedAt : 0);

	onMount(() => {
		const stored = localStorage.getItem(restTimerStorageKey);
		if (stored) {
			try {
				const parsed = JSON.parse(stored) as TimerState;
				if (Number.isFinite(parsed.endsAt) && Number.isFinite(parsed.durationMs)) {
					restTimer = parsed;
				}
			} catch {
				localStorage.removeItem(restTimerStorageKey);
			}
		}
		const interval = window.setInterval(() => (now = Date.now()), 250);
		return () => window.clearInterval(interval);
	});

	async function start() {
		busy = true;
		message = '';
		try {
			await startActiveWorkout({});
			await invalidateAll();
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not start workout.';
		} finally {
			busy = false;
		}
	}

	async function finish() {
		busy = true;
		message = '';
		try {
			const completed = await finishWorkout({});
			localStorage.removeItem(restTimerStorageKey);
			await goto(`/train/history/${completed.id}`);
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not finish workout.';
		} finally {
			busy = false;
		}
	}

	async function saveSet(input: {
		sessionExerciseId: string;
		reps: number;
		displayWeightG: number;
		type: 'warmup' | 'working' | 'backoff' | 'drop' | 'failure' | 'amrap' | 'technique' | 'other';
		rir: number | null;
		rpeX10: number | null;
		notes: string | null;
	}) {
		await logSet(input);
		await invalidateAll();
	}

	function startRest(seconds: number) {
		now = Date.now();
		saveRestTimer(startTimer(seconds * 1000, now));
	}

	function saveRestTimer(next: TimerState) {
		restTimer = next;
		localStorage.setItem(restTimerStorageKey, JSON.stringify(next));
	}

	async function toggleSkip(sessionExerciseId: string, skipped: boolean) {
		await toggleExerciseSkipped({ sessionExerciseId, skipped });
		await invalidateAll();
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		{#if workout}
			<header class="flex flex-col gap-1">
				<Badge>ACTIVE SESSION</Badge>
				<h1 class="text-3xl font-semibold tracking-tight">Train</h1>
				<p class="text-muted-foreground text-sm tabular-nums">
					Started {new Date(workout.startedAt).toLocaleTimeString([], {
						hour: 'numeric',
						minute: '2-digit'
					})} · {formatClock(sessionElapsed)} elapsed
				</p>
			</header>
			<div class="flex flex-col gap-3">
				{#if restTimer && restRemaining > 0}
					<Card.Root size="sm">
						<Card.Content class="flex items-center justify-between gap-3 py-4">
							<div class="flex items-center gap-3">
								<TimerIcon />
								<div class="flex flex-col gap-0.5">
									<span class="font-medium">Rest</span><span class="text-muted-foreground text-sm"
										>Take a breath, then get after it.</span
									>
								</div>
							</div>
							<div class="flex items-center gap-2">
								<span class="font-mono text-xl tabular-nums">{formatClock(restRemaining)}</span
								><Button
									size="sm"
									variant="outline"
									onclick={() => restTimer && saveRestTimer(extendTimer(restTimer, 30_000))}
									>+30s</Button
								>
							</div>
						</Card.Content>
					</Card.Root>
				{/if}
				<Card.Root>
					<Card.Header
						><Card.Title>Today’s exercises</Card.Title><Card.Description
							>{workout.exercises.length} movements</Card.Description
						></Card.Header
					>
					<Card.Content
						><p class="text-muted-foreground text-sm">
							Log each working set as you complete it.
						</p></Card.Content
					>
					<Card.Footer
						><Button class="w-full" disabled={busy} onclick={finish}
							>{#if busy}<Spinner data-icon="inline-start" />{/if}<CheckIcon
								data-icon="inline-start"
							/>Finish workout</Button
						></Card.Footer
					>
				</Card.Root>
				{#each workout.exercises as exercise}<WorkoutExerciseCard
						{exercise}
						onLog={saveSet}
						onRest={startRest}
						onToggleSkip={toggleSkip}
					/>{:else}<p class="text-muted-foreground text-sm">
						This plan day has no exercises yet. Add them from the plan editor next.
					</p>{/each}
			</div>
		{:else}
			<Empty.Root class="border-border border"
				><Empty.Header
					><Empty.Media variant="icon"><DumbbellIcon /></Empty.Media><Empty.Title
						>Ready when you are</Empty.Title
					><Empty.Description
						>Starting creates a session you can safely resume after closing Ascend.</Empty.Description
					></Empty.Header
				><Empty.Content
					><Button disabled={busy} onclick={start}
						>{#if busy}<Spinner data-icon="inline-start" />{/if}<PlayIcon
							data-icon="inline-start"
						/>Start workout</Button
					></Empty.Content
				></Empty.Root
			>
		{/if}
		{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
	</main>
	{#snippet pending()}<div class="text-muted-foreground p-4 text-sm">
			Loading workout…
		</div>{/snippet}
</svelte:boundary>
