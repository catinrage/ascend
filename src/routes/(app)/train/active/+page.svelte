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
	import RestScreen from '$lib/components/workout/RestScreen.svelte';
	import type { SetValues } from '$lib/components/workout/SetLogger.svelte';
	import { nextExercise, otherOpenExercises, supersetStep } from '$lib/domain/set-flow';
	import { isAssisted } from '$lib/domain/assisted';
	import type { SetSides } from '$lib/domain/sides';
	import { addToBests, newRecords } from '$lib/domain/records';
	import { createScreenWakeLock, primeAlertSound, timerAlert } from '$lib/client/alerts';
	import { pushEnabled } from '$lib/client/push';
	import { cancelRestAlert, scheduleRestAlert } from '$lib/features/push/push.remote';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import { setLabel, setParts, targetLabel } from '$lib/domain/set-label';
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
	const REST_END_BUZZ_WINDOW_MS = 3000;
	const wakeLock = createScreenWakeLock();
	// This device gets a push when a rest ends, so the alert reaches a locked phone.
	let lockScreenAlerts = $state(false);
	const DEFAULT_REST_SECONDS = 90;
	let busy = $state(false);
	let message = $state('');
	let restTimer = $state<TimerState | null>(null);
	let now = $state(Date.now());
	let pendingSets = $state<QueuedWorkoutSet[]>([]);
	let syncing = $state(false);
	let syncMessage = $state('');
	let undoing = $state(false);
	let readinessOpen = $state(false);
	// Bests beaten by the set just logged, shown until the next set.
	let latestRecords = $state<{ sessionExerciseId: string; labels: string[] } | null>(null);
	// A superset round just ended: the exercise to start the next round with once rested.
	let afterRest = $state<string | null>(null);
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
	const selectedDoneCount = $derived(
		selected ? selected.sets.length + (pendingCounts[selected.id] ?? 0) : 0
	);
	const plannedExercises = $derived(
		(workout?.exercises ?? []).filter(
			(exercise) => exercise.planned !== false && !exercise.continuedBy
		)
	);
	const selectedPosition = $derived.by(() => {
		const index = plannedExercises.findIndex((exercise) => exercise.id === selected?.id);
		return index === -1 ? null : { index: index + 1, total: plannedExercises.length };
	});
	const supersetPartners = $derived(
		selected?.supersetGroup
			? (workout?.exercises ?? [])
					.filter(
						(exercise) =>
							exercise.supersetGroup === selected.supersetGroup && exercise.id !== selected.id
					)
					.map((exercise) => exercise.name)
			: []
	);
	const upNextExercise = $derived(
		workout && selected ? nextExercise(workout.exercises, selected.id, pendingCounts) : null
	);
	// Any other unfinished exercise can be done instead, in whatever order the gym allows.
	const alternatives = $derived(
		workout && selected
			? otherOpenExercises(workout.exercises, selected.id, pendingCounts).map(({ id, name }) => ({
					id,
					name
				}))
			: []
	);
	// Home workouts and exercises added on the day have no plan to follow: back to the list.
	const nextLabel = $derived(
		upNextExercise
			? `Next: ${upNextExercise.name}`
			: home ||
				  workout?.exercises.some(
						(exercise) => exercise.planned === false && exercise.sets.length === 0
				  )
				? 'All exercises'
				: 'Finish workout'
	);
	// The set just logged and what follows it, shown while resting.
	const restContext = $derived.by(() => {
		if (!selected) return null;
		const latest =
			currentPendingSets.filter((set) => set.sessionExerciseId === selected.id).at(-1) ??
			selected.sets.at(-1);
		if (!latest) return null;
		const setCount = selected.target?.setCount ?? null;
		const number = selectedDoneCount;
		const parts = setParts({
			...latest,
			durationSeconds: latest.durationSeconds ?? null,
			assisted: isAssisted(selected.loadType)
		});
		// Each side reads best in full: `R 10.0 kg × 10 · L 5.0 kg × 12`.
		const amount = latest.sides
			? setLabel({ ...latest, durationSeconds: latest.durationSeconds ?? null })
			: parts.load
				? `${parts.load} ${parts.amount}`
				: parts.amount;
		const logged = `Set ${number}${setCount ? ` of ${setCount}` : ''} · ${amount}`;
		const nextRound = afterRest
			? workout?.exercises.find((exercise) => exercise.id === afterRest)
			: null;
		const upNext = nextRound
			? { title: nextRound.name, detail: 'Superset · next round' }
			: setCount !== null && number >= setCount
				? {
						title: upNextExercise?.name ?? (home ? 'Your next exercise' : 'Finish the workout'),
						detail: upNextExercise?.target
							? targetLabel({
									...upNextExercise.target,
									durationSeconds: upNextExercise.target.durationSeconds ?? null
								})
							: null
					}
				: // The next set starts from the one just done.
					{ title: `Set ${number + 1}${setCount ? ` of ${setCount}` : ''}`, detail: amount };
		// Only a set already on the server can be taken back from here.
		const undoId = 'position' in latest ? latest.id : null;
		return { logged, upNext, undoId };
	});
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
		sides: SetSides | null;
	} | null>(null);
	const restRemaining = $derived(restTimer ? remainingMs(restTimer, now) : 0);
	const resting = $derived(restTimer !== null && restRemaining > 0);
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

	// When a rest runs out: chime and buzz (if it just happened, not on reopening later) and
	// clear it. The server's push covers a locked phone.
	$effect(() => {
		if (!restTimer || restRemaining > 0) return;
		if (now - restTimer.endsAt < REST_END_BUZZ_WINDOW_MS) timerAlert(settings);
		restTimer = null;
		localStorage.removeItem(restTimerStorageKey);
		openNextRound();
	});

	// The screen stays on through the workout, as the setting asks.
	$effect(() => {
		void wakeLock.sync(Boolean(workout) && settings?.wakeLockDuringWorkout !== 0);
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
		// The browser drops the wake lock whenever the page is hidden.
		const handleVisibility = () =>
			void wakeLock.sync(Boolean(workout) && settings?.wakeLockDuringWorkout !== 0);
		document.addEventListener('visibilitychange', handleVisibility);
		void pushEnabled().then((enabled) => (lockScreenAlerts = enabled));
		void getActiveWorkoutSnapshot<ActiveWorkout>().then((snapshot) => {
			if (!serverResult.reachable && snapshot) offlineWorkout = snapshot;
		});
		void refreshPendingSets().then(() => syncQueuedSets());
		return () => {
			window.clearInterval(interval);
			window.removeEventListener('online', handleOnline);
			document.removeEventListener('visibilitychange', handleVisibility);
			void wakeLock.sync(false);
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
					platesPerSideG: queued.platesPerSideG,
					sides: queued.sides ?? null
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
			clearRest();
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
			clearRest();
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

	async function saveSet(input: SetValues & { sessionExerciseId: string }) {
		if (!workout) throw new Error('No active workout was found.');
		lastDeletedSet = null;
		// Still inside the tap, so the chime may play when this rest ends.
		void primeAlertSound(settings);
		latestRecords = recordsFor(input);
		const queued = {
			id: crypto.randomUUID(),
			sessionId: workout.id,
			...input,
			queuedAt: Date.now()
		};
		await queueWorkoutSet(queued);
		pendingSets = [...pendingSets, queued];
		// The set is safe on this device, so rest starts now even if the upload is slow. In a
		// superset the partner comes straight after, and the rest waits for the round's end.
		const exercise = workout.exercises.find((item) => item.id === input.sessionExerciseId);
		const step = supersetStep(workout.exercises, input.sessionExerciseId, pendingCounts);
		if (step && (!step.rest || settings?.autoStartRestTimer === 0)) {
			afterRest = null;
			void openExercise(step.next.id);
		} else {
			afterRest = step?.next.id ?? null;
			startRest(exercise?.restSeconds ?? DEFAULT_REST_SECONDS);
		}
		try {
			await logSet({ id: queued.id, ...input });
			await removeQueuedWorkoutSet(queued.id);
			await refreshPendingSets();
			syncMessage = '';
			await invalidateAll();
		} catch {
			syncMessage = 'Set saved locally. It will sync when connection returns.';
		}
	}

	/** The bests a set about to be logged beats, counting the sets done earlier today. */
	function recordsFor(input: SetValues & { sessionExerciseId: string }) {
		const exercise = workout?.exercises.find((item) => item.id === input.sessionExerciseId);
		// Offline copies from before records existed have no bests.
		if (!exercise?.bests) return null;
		const options = { assisted: isAssisted(exercise.loadType) };
		const bests = structuredClone(exercise.bests);
		const today = [
			...exercise.sets,
			...currentPendingSets.filter((set) => set.sessionExerciseId === exercise.id)
		];
		for (const set of today) {
			addToBests(bests, { ...set, durationSeconds: set.durationSeconds ?? null }, options);
		}
		const labels = newRecords(bests, input, options).map((record) => record.label);
		if (labels.length) navigator.vibrate?.([80, 60, 80, 60, 160]);
		return labels.length ? { sessionExerciseId: exercise.id, labels } : null;
	}

	function startRest(seconds: number) {
		if (settings?.autoStartRestTimer === 0) return;
		now = Date.now();
		saveRestTimer(startTimer(seconds * 1000, now));
	}

	function saveRestTimer(next: TimerState) {
		restTimer = next;
		localStorage.setItem(restTimerStorageKey, JSON.stringify(next));
		if (lockScreenAlerts) {
			scheduleRestAlert({
				endsAt: next.endsAt,
				title: 'Rest is over',
				body: 'Time for your next set.'
			}).catch(() => undefined);
		}
	}

	/** Skips the rest of a rest, then carries on with the superset's next round. */
	function skipRest() {
		const nextRound = afterRest;
		clearRest();
		if (nextRound) void openExercise(nextRound);
	}

	function openNextRound() {
		if (!afterRest) return;
		const id = afterRest;
		afterRest = null;
		void openExercise(id);
	}

	/** Ends the rest early (skipped, undone or the workout is over). */
	function clearRest() {
		restTimer = null;
		afterRest = null;
		localStorage.removeItem(restTimerStorageKey);
		if (lockScreenAlerts) cancelRestAlert({}).catch(() => undefined);
	}

	/** After an exercise: straight to the next planned one, else the list or finishing up. */
	function goNext() {
		if (upNextExercise) return openExercise(upNextExercise.id);
		if (nextLabel === 'Finish workout') {
			finishOpen = true;
			return;
		}
		return openExercise(null);
	}

	/** Takes back the set just logged, from the rest screen. */
	async function undoLatest(id: string) {
		undoing = true;
		try {
			await removeSet(id);
			lastDeletedSet = null;
			latestRecords = null;
			clearRest();
		} catch (error) {
			message = errorMessage(error, 'Could not undo the set.');
		} finally {
			undoing = false;
		}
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

	async function updateSet(input: SetValues & { id: string }) {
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
			{#if selected && !warmingUp}
				<!-- While doing an exercise, the session shrinks to one line so the set gets the screen. -->
				<header class="-mt-1 flex items-center justify-between gap-3">
					<Button variant="ghost" size="sm" class="-ml-2" onclick={() => openExercise(null)}
						><ArrowLeftIcon data-icon="inline-start" />All exercises</Button
					>
					<span class="text-muted-foreground flex items-center gap-2 text-xs tabular-nums">
						{#if currentPendingSets.length}<Badge variant="secondary"
								>{currentPendingSets.length} queued</Badge
							>{/if}
						{home ? HOME_WORKOUT_NAME : (workout.dayName ?? 'Workout')} · {formatClock(
							sessionElapsed
						)}
					</span>
				</header>
			{:else}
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
			{/if}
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
					{#if resting && restTimer && restContext}
						{@const undoId = restContext.undoId}
						<RestScreen
							remainingMs={restRemaining}
							totalMs={restTimer.durationMs}
							logged={restContext.logged}
							upNext={restContext.upNext}
							records={latestRecords?.sessionExerciseId === selected.id ? latestRecords.labels : []}
							{undoing}
							onSkip={skipRest}
							onExtend={(ms) => restTimer && saveRestTimer(extendTimer(restTimer, ms))}
							onUndo={undoId ? () => undoLatest(undoId) : undefined}
						/>
					{:else}
						{#if latestRecords?.sessionExerciseId === selected.id}
							<p
								class="bg-highlight/15 text-highlight flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold"
								role="status"
							>
								<TrophyIcon class="size-4 shrink-0" />New record · {latestRecords.labels.join(
									' · '
								)}
							</p>
						{/if}
						{#key selected.id}
							<WorkoutExerciseCard
								exercise={selected}
								{home}
								{bars}
								{plates}
								substitutionOptions={workout.substitutionOptions}
								pendingSets={currentPendingSets.filter(
									(set) => set.sessionExerciseId === selected.id
								)}
								position={selectedPosition}
								{nextLabel}
								{alternatives}
								supersetWith={supersetPartners}
								upNextId={upNextExercise?.id ?? null}
								onNext={goNext}
								onOpen={openExercise}
								onLog={saveSet}
								onUpdate={updateSet}
								onDelete={removeSet}
								onSubstitute={substituteExercise}
								onToggleSkip={toggleSkip}
								onRemove={removeExercise}
							/>
						{/key}
					{/if}
				{:else}
					{#if resting}
						<Card.Root size="sm">
							<Card.Content class="flex items-center justify-between gap-3 py-4">
								<div class="flex items-center gap-3">
									<TimerIcon />
									<span class="font-medium">Rest</span>
								</div>
								<div class="flex items-center gap-1.5">
									<span class="font-mono text-xl tabular-nums">{formatClock(restRemaining)}</span
									><Button size="sm" variant="outline" onclick={clearRest}>Skip</Button>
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
