<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import HouseIcon from '@lucide/svelte/icons/house';
	import ListChecksIcon from '@lucide/svelte/icons/list-checks';
	import ActivityIcon from '@lucide/svelte/icons/activity';
	import PlayIcon from '@lucide/svelte/icons/play';
	import TimerIcon from '@lucide/svelte/icons/timer';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import { Spinner } from '$lib/components/ui/spinner';
	import WorkoutExerciseCard from '$lib/components/WorkoutExerciseCard.svelte';
	import WorkoutReadinessCard from '$lib/components/WorkoutReadinessCard.svelte';
	import ExerciseChooser from '$lib/components/workout/ExerciseChooser.svelte';
	import FinishWorkoutDialog, {
		type FinishDetails
	} from '$lib/components/workout/FinishWorkoutDialog.svelte';
	import WarmupStep from '$lib/components/workout/WarmupStep.svelte';
	import CancelWorkoutDialog from '$lib/components/workout/CancelWorkoutDialog.svelte';
	import { page } from '$app/state';
	import { getBars, getPlateInventory } from '$lib/features/library/library.remote';
	import { getSettings } from '$lib/features/settings/settings.remote';
	import { HOME_WORKOUT_NAME } from '$lib/domain/session-name';
	import {
		clearActiveWorkoutSnapshot,
		getActiveWorkoutSnapshot,
		listQueuedWorkoutSets,
		queueWorkoutSet,
		removeQueuedWorkoutSet,
		saveActiveWorkoutSnapshot,
		type QueuedWorkoutSet
	} from '$lib/client/offline/workoutQueue';
	import {
		extendTimer,
		formatClock,
		remainingMs,
		startTimer,
		type TimerState
	} from '$lib/domain/timer';
	import {
		finishWorkout,
		cancelWorkout,
		editWorkoutSet,
		getActiveWorkoutDetailData,
		logSet,
		removeLatestWorkoutSet,
		replaceWorkoutExercise,
		addExerciseToWorkout,
		removeExerciseFromWorkout,
		saveWorkoutSessionDetails,
		setWarmup,
		startActiveWorkout,
		startHomeWorkoutSession,
		toggleExerciseSkipped
	} from '$lib/features/workouts/workouts.remote';

	// One await for all of the page's queries: they load in parallel and resolve together.
	const [serverResult, settings, bars, plates] = $derived(
		await Promise.all([
			getActiveWorkoutDetailData().then(
				(value) => ({ reachable: true as const, value }),
				() => ({ reachable: false as const, value: null })
			),
			getSettings().catch(() => null),
			getBars().catch(() => []),
			getPlateInventory().catch(() => [])
		])
	);
	const serverWorkout = $derived(serverResult.value);
	type ActiveWorkout = NonNullable<typeof serverWorkout>;
	let offlineWorkout = $state<ActiveWorkout | null>(null);
	const workout = $derived(serverWorkout ?? offlineWorkout);
	const restTimerStorageKey = 'ascend:rest-timer';
	let busy = $state(false);
	let message = $state('');
	let restTimer = $state<TimerState | null>(null);
	let now = $state(Date.now());
	let pendingSets = $state<QueuedWorkoutSet[]>([]);
	let syncing = $state(false);
	let syncMessage = $state('');
	let undoing = $state(false);
	let readinessOpen = $state(false);
	let finishOpen = $state(false);
	let finishError = $state('');
	let cancelOpen = $state(false);
	let cancelError = $state('');
	// Exercises done at home, outside the plan. Older offline copies have no kind: gym.
	const home = $derived(workout?.kind === 'home');
	// Older offline copies have no warm-up fields; treat those as past the warm-up. Home
	// workouts have no warm-up step.
	const warmingUp = $derived(!home && workout?.warmupEndedAt === null);
	// The exercise being done is kept in the URL (?exercise=…) so back returns to the list.
	const selectedId = $derived(page.url.searchParams.get('exercise'));
	const selected = $derived(
		workout?.exercises.find((exercise) => exercise.id === selectedId) ?? null
	);
	const pendingCounts = $derived(
		Object.fromEntries(
			(workout?.exercises ?? []).map((exercise) => [
				exercise.id,
				currentPendingSets.filter((set) => set.sessionExerciseId === exercise.id).length
			])
		)
	);
	const selectedDone = $derived(
		selected?.target
			? selected.sets.length + (pendingCounts[selected.id] ?? 0) >= selected.target.setCount
			: false
	);
	const finishSummary = $derived.by(() => {
		if (!workout) return '';
		const sets = workout.exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
		const trained = workout.exercises.filter((exercise) => exercise.sets.length > 0).length;
		const minutes = Math.max(1, Math.round(sessionElapsed / 60_000));
		return `${trained} ${trained === 1 ? 'exercise' : 'exercises'} · ${sets} ${sets === 1 ? 'set' : 'sets'} · ${minutes} min`;
	});
	let lastDeletedSet = $state<{
		id: string;
		sessionExerciseId: string;
		reps: number | null;
		durationSeconds: number | null;
		bouts: number[] | null;
		displayWeightG: number;
		type: 'warmup' | 'working' | 'backoff' | 'drop' | 'failure' | 'amrap' | 'technique' | 'other';
		rir: number | null;
		rpeX10: number | null;
		notes: string | null;
		barId: string | null;
		platesPerSideG: number[] | null;
	} | null>(null);
	const restRemaining = $derived(restTimer ? remainingMs(restTimer, now) : 0);
	const sessionElapsed = $derived(workout ? now - workout.startedAt : 0);
	const currentPendingSets = $derived(
		workout ? pendingSets.filter((set) => set.sessionId === workout.id) : []
	);
	const loggedSetCount = $derived(
		(workout?.exercises ?? []).reduce((total, exercise) => total + exercise.sets.length, 0) +
			currentPendingSets.length
	);

	$effect(() => {
		if (!serverResult.reachable) return;
		if (serverWorkout) void saveActiveWorkoutSnapshot(serverWorkout);
		else {
			offlineWorkout = null;
			void clearActiveWorkoutSnapshot();
		}
	});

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
		const handleOnline = () => void syncQueuedSets();
		window.addEventListener('online', handleOnline);
		void getActiveWorkoutSnapshot<ActiveWorkout>().then((snapshot) => {
			if (!serverResult.reachable && snapshot) offlineWorkout = snapshot;
		});
		void refreshPendingSets().then(() => syncQueuedSets());
		return () => {
			window.clearInterval(interval);
			window.removeEventListener('online', handleOnline);
		};
	});

	async function refreshPendingSets() {
		pendingSets = await listQueuedWorkoutSets();
	}

	async function syncQueuedSets() {
		if (syncing || !navigator.onLine) return;
		syncing = true;
		let synced = 0;
		try {
			for (const queued of await listQueuedWorkoutSets()) {
				await logSet({
					id: queued.id,
					sessionExerciseId: queued.sessionExerciseId,
					reps: queued.reps,
					durationSeconds: queued.durationSeconds ?? null,
					bouts: queued.bouts ?? null,
					displayWeightG: queued.displayWeightG,
					type: queued.type,
					rir: queued.rir,
					rpeX10: queued.rpeX10,
					notes: queued.notes,
					barId: queued.barId,
					platesPerSideG: queued.platesPerSideG
				});
				await removeQueuedWorkoutSet(queued.id);
				synced += 1;
			}
			await refreshPendingSets();
			if (synced > 0) {
				syncMessage = `${synced} locally saved ${synced === 1 ? 'set' : 'sets'} synced.`;
				await invalidateAll();
			}
		} catch {
			await refreshPendingSets();
			syncMessage = 'Sets are saved locally and will retry automatically.';
		} finally {
			syncing = false;
		}
	}

	async function start() {
		busy = true;
		message = '';
		try {
			await startActiveWorkout({});
			await invalidateAll();
		} catch (error) {
			message = errorMessage(
				error,
				'Could not start a workout. If today is a rest day, choose a day on Train.'
			);
		} finally {
			busy = false;
		}
	}

	async function startHome() {
		busy = true;
		message = '';
		try {
			await startHomeWorkoutSession({});
			await invalidateAll();
		} catch (error) {
			message = errorMessage(error, 'Could not start a home workout.');
		} finally {
			busy = false;
		}
	}

	async function finish(details: FinishDetails) {
		busy = true;
		finishError = '';
		try {
			await syncQueuedSets();
			if (currentPendingSets.length > 0) {
				finishError = 'Reconnect so locally saved sets can sync before finishing this workout.';
				return;
			}
			const completed = await finishWorkout(details);
			localStorage.removeItem(restTimerStorageKey);
			await clearActiveWorkoutSnapshot();
			finishOpen = false;
			await goto(`/train/history/${completed.id}`);
		} catch (error) {
			finishError = errorMessage(error, 'Could not finish workout.');
		} finally {
			busy = false;
		}
	}

	/** Deletes a workout started by accident, including sets still waiting to sync. */
	async function cancel() {
		if (!workout) return;
		busy = true;
		cancelError = '';
		try {
			await cancelWorkout({});
			for (const set of currentPendingSets) await removeQueuedWorkoutSet(set.id);
			await clearActiveWorkoutSnapshot();
			localStorage.removeItem(restTimerStorageKey);
			restTimer = null;
			cancelOpen = false;
			await invalidateAll();
			await goto('/train');
		} catch (error) {
			cancelError = errorMessage(error, 'Could not cancel the workout.');
		} finally {
			busy = false;
		}
	}

	async function runWorkoutAction(action: () => Promise<unknown>, fallback: string) {
		busy = true;
		message = '';
		try {
			await action();
			await invalidateAll();
			return true;
		} catch (error) {
			message = errorMessage(error, fallback);
			return false;
		} finally {
			busy = false;
		}
	}

	function warmup(action: 'start' | 'finish' | 'skip') {
		return runWorkoutAction(() => setWarmup({ action }), 'Could not update the warm-up.');
	}

	async function addExercise(exerciseId: string) {
		let addedId = '';
		const ok = await runWorkoutAction(async () => {
			addedId = (await addExerciseToWorkout({ exerciseId })).id;
		}, 'Could not add the exercise.');
		if (ok) await openExercise(addedId);
	}

	function openExercise(id: string | null) {
		return goto(id ? `?exercise=${id}` : page.url.pathname, { noScroll: false });
	}

	async function removeExercise(sessionExerciseId: string) {
		await removeExerciseFromWorkout({ sessionExerciseId });
		await invalidateAll();
		await openExercise(null);
	}

	async function saveSet(input: {
		sessionExerciseId: string;
		reps: number | null;
		durationSeconds: number | null;
		bouts: number[] | null;
		displayWeightG: number;
		type: 'warmup' | 'working' | 'backoff' | 'drop' | 'failure' | 'amrap' | 'technique' | 'other';
		rir: number | null;
		rpeX10: number | null;
		notes: string | null;
		barId: string | null;
		platesPerSideG: number[] | null;
	}) {
		if (!workout) throw new Error('No active workout was found.');
		lastDeletedSet = null;
		const queued = {
			id: crypto.randomUUID(),
			sessionId: workout.id,
			...input,
			queuedAt: Date.now()
		};
		await queueWorkoutSet(queued);
		pendingSets = [...pendingSets, queued];
		try {
			await logSet({ id: queued.id, ...input });
			await removeQueuedWorkoutSet(queued.id);
			await refreshPendingSets();
			syncMessage = 'Set synced.';
			await invalidateAll();
		} catch {
			syncMessage = 'Set saved locally. It will sync when connection returns.';
		}
	}

	function startRest(seconds: number) {
		if (settings?.autoStartRestTimer === 0) return;
		now = Date.now();
		saveRestTimer(startTimer(seconds * 1000, now));
	}

	function saveRestTimer(next: TimerState) {
		restTimer = next;
		localStorage.setItem(restTimerStorageKey, JSON.stringify(next));
	}

	async function toggleSkip(
		sessionExerciseId: string,
		skipped: boolean,
		reason:
			'pain' | 'equipment_unavailable' | 'time' | 'coach_instruction' | 'fatigue' | 'other' | null
	) {
		await toggleExerciseSkipped({ sessionExerciseId, skipped, reason });
		await invalidateAll();
	}

	async function substituteExercise(
		sessionExerciseId: string,
		exerciseId: string,
		reason: string | null
	) {
		const replacement = await replaceWorkoutExercise({ sessionExerciseId, exerciseId, reason });
		await invalidateAll();
		// Switching mid-way creates a new entry for the remaining sets; continue there.
		if (replacement.id !== sessionExerciseId) await openExercise(replacement.id);
	}

	async function updateSet(input: {
		id: string;
		reps: number | null;
		durationSeconds: number | null;
		bouts: number[] | null;
		displayWeightG: number;
		type: 'warmup' | 'working' | 'backoff' | 'drop' | 'failure' | 'amrap' | 'technique' | 'other';
		rir: number | null;
		rpeX10: number | null;
		notes: string | null;
		barId: string | null;
		platesPerSideG: number[] | null;
	}) {
		await editWorkoutSet(input);
		await invalidateAll();
	}

	async function removeSet(id: string) {
		lastDeletedSet = await removeLatestWorkoutSet({ id });
		await invalidateAll();
	}

	async function undoRemoveSet() {
		if (!lastDeletedSet) return;
		undoing = true;
		try {
			await logSet(lastDeletedSet);
			lastDeletedSet = null;
			await invalidateAll();
		} finally {
			undoing = false;
		}
	}

	async function saveSessionDetails(input: {
		energyBefore: number | null;
		sleepHours: number | null;
		soreness: number | null;
		motivation: number | null;
		notes: string | null;
	}) {
		await saveWorkoutSessionDetails(input);
		await invalidateAll();
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		{#if workout}
			{#snippet checkIn()}
				<Button
					class="bg-card h-auto w-full justify-between rounded-xl border px-4 py-3 text-left"
					variant="ghost"
					aria-expanded={readinessOpen}
					onclick={() => (readinessOpen = !readinessOpen)}
				>
					<span class="flex items-center gap-3">
						<span
							class="bg-secondary text-secondary-foreground flex size-9 items-center justify-center rounded-lg"
							><ActivityIcon /></span
						>
						<span class="flex flex-col gap-0.5">
							<span>Session check-in</span>
							<span class="text-muted-foreground text-xs font-normal">
								{workout.energyBefore
									? `Energy ${workout.energyBefore}/5`
									: 'Energy, sleep, and focus'}
							</span>
						</span>
					</span>
					<ChevronDownIcon
						class={readinessOpen ? 'rotate-180 transition-transform' : 'transition-transform'}
					/>
				</Button>
				{#if readinessOpen}
					<WorkoutReadinessCard
						values={{
							energyBefore: workout.energyBefore,
							sleepHours: workout.sleepHours,
							soreness: workout.soreness,
							motivation: workout.motivation,
							notes: workout.notes
						}}
						onSave={saveSessionDetails}
					/>
				{/if}
			{/snippet}
			<header class="flex flex-col gap-1">
				<div class="flex items-center justify-between gap-3">
					<Badge>{serverResult.reachable ? 'ACTIVE SESSION' : 'OFFLINE MIRROR'}</Badge>
					{#if currentPendingSets.length}<Badge variant="secondary"
							>{currentPendingSets.length} queued</Badge
						>{/if}
				</div>
				<h1 class="text-3xl font-semibold tracking-tight">
					{home ? HOME_WORKOUT_NAME : (workout.dayName ?? 'Workout')}
				</h1>
				<p class="text-muted-foreground text-sm tabular-nums">
					{workout.planName ? `${workout.planName} · ` : ''}Started {new Date(
						workout.startedAt
					).toLocaleTimeString([], {
						hour: 'numeric',
						minute: '2-digit'
					})} · {formatClock(sessionElapsed)} elapsed
				</p>
			</header>
			<div class="flex flex-col gap-3" data-stagger>
				{#if lastDeletedSet}
					<div
						class="bg-card border-border flex items-center justify-between gap-3 rounded-xl border p-3 shadow-sm"
					>
						<p class="text-sm">Latest set removed.</p>
						<Button variant="outline" size="sm" disabled={undoing} onclick={undoRemoveSet}>
							{#if undoing}<Spinner data-icon="inline-start" />{:else}<UndoIcon
									data-icon="inline-start"
								/>{/if}
							Undo
						</Button>
					</div>
				{/if}
				{#if warmingUp}
					<WarmupStep
						startedAt={workout.warmupStartedAt}
						{now}
						{busy}
						onStart={() => warmup('start')}
						onFinish={() => warmup('finish')}
						onSkip={() => warmup('skip')}
						onCancel={() => (cancelOpen = true)}
					/>
					{@render checkIn()}
				{:else if selected}
					<Button variant="ghost" size="sm" class="self-start" onclick={() => openExercise(null)}
						><ArrowLeftIcon data-icon="inline-start" />All exercises</Button
					>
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
								<div class="flex items-center gap-1.5">
									<span class="font-mono text-xl tabular-nums">{formatClock(restRemaining)}</span
									><Button
										size="sm"
										variant="outline"
										onclick={() => restTimer && saveRestTimer(extendTimer(restTimer, 15_000))}
										>+15s</Button
									>
									<Button
										size="sm"
										variant="outline"
										onclick={() => restTimer && saveRestTimer(extendTimer(restTimer, 30_000))}
										>+30s</Button
									>
								</div>
							</Card.Content>
						</Card.Root>
					{/if}
					<WorkoutExerciseCard
						exercise={selected}
						{home}
						{bars}
						{plates}
						substitutionOptions={workout.substitutionOptions}
						pendingSets={currentPendingSets.filter((set) => set.sessionExerciseId === selected.id)}
						onLog={saveSet}
						onUpdate={updateSet}
						onDelete={removeSet}
						onSubstitute={substituteExercise}
						onRest={startRest}
						onToggleSkip={toggleSkip}
						onRemove={removeExercise}
					/>
					<!-- Exercises without a target (added on the day, or at home) are done when you say so. -->
					{#if selectedDone || selected.isSkipped === 1 || selected.continuedBy || (!selected.target && selected.sets.length + (pendingCounts[selected.id] ?? 0) > 0)}
						<Button class="w-full" onclick={() => openExercise(null)}
							><ListChecksIcon data-icon="inline-start" />Choose the next exercise</Button
						>
					{/if}
				{:else}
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
								<div class="flex items-center gap-1.5">
									<span class="font-mono text-xl tabular-nums">{formatClock(restRemaining)}</span
									><Button
										size="sm"
										variant="outline"
										onclick={() => restTimer && saveRestTimer(extendTimer(restTimer, 15_000))}
										>+15s</Button
									>
									<Button
										size="sm"
										variant="outline"
										onclick={() => restTimer && saveRestTimer(extendTimer(restTimer, 30_000))}
										>+30s</Button
									>
								</div>
							</Card.Content>
						</Card.Root>
					{/if}
					{@render checkIn()}
					<ExerciseChooser
						exercises={workout.exercises}
						{pendingCounts}
						{home}
						suggestionIds={workout.homeSuggestionIds ?? []}
						library={workout.substitutionOptions}
						disabled={busy || !serverResult.reachable}
						onAdd={addExercise}
					/>
					<Button class="w-full" disabled={busy} onclick={() => (finishOpen = true)}
						><CheckIcon data-icon="inline-start" />Finish workout</Button
					>
					<Button
						variant="ghost"
						class="text-destructive w-full"
						disabled={busy || !serverResult.reachable}
						onclick={() => (cancelOpen = true)}>Cancel workout</Button
					>
				{/if}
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
					><Button href="/train" variant="outline">Choose a day</Button><Button
						variant="outline"
						disabled={busy}
						onclick={startHome}><HouseIcon data-icon="inline-start" />Home workout</Button
					></Empty.Content
				></Empty.Root
			>
		{/if}
		{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
		{#if workout}
			<CancelWorkoutDialog
				bind:open={cancelOpen}
				loggedSets={loggedSetCount}
				{busy}
				error={cancelError}
				onConfirm={cancel}
			/>
			<FinishWorkoutDialog
				bind:open={finishOpen}
				{busy}
				error={finishError}
				summary={finishSummary}
				onFinish={finish}
			/>
		{/if}
		{#if syncMessage}<p class="text-muted-foreground text-center text-xs">{syncMessage}</p>{/if}
	</main>
	{#snippet pending()}<AppLoading label="Loading workout" />{/snippet}
</svelte:boundary>
