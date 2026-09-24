<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { parseDecimal } from '$lib/domain/numbers';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import ActivityIcon from '@lucide/svelte/icons/activity';
	import PlayIcon from '@lucide/svelte/icons/play';
	import TimerIcon from '@lucide/svelte/icons/timer';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import { Spinner } from '$lib/components/ui/spinner';
	import WorkoutExerciseCard from '$lib/components/WorkoutExerciseCard.svelte';
	import WorkoutReadinessCard from '$lib/components/WorkoutReadinessCard.svelte';
	import { getBars, getPlateInventory } from '$lib/features/library/library.remote';
	import { getSettings } from '$lib/features/settings/settings.remote';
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
		editWorkoutSet,
		getActiveWorkoutDetailData,
		logSet,
		removeLatestWorkoutSet,
		replaceWorkoutExercise,
		saveWorkoutSessionDetails,
		startActiveWorkout,
		toggleExerciseSkipped
	} from '$lib/features/workouts/workouts.remote';

	const serverResult = $derived(
		await getActiveWorkoutDetailData().then(
			(value) => ({ reachable: true as const, value }),
			() => ({ reachable: false as const, value: null })
		)
	);
	const serverWorkout = $derived(serverResult.value);
	type ActiveWorkout = NonNullable<typeof serverWorkout>;
	let offlineWorkout = $state<ActiveWorkout | null>(null);
	const workout = $derived(serverWorkout ?? offlineWorkout);
	const settings = $derived(await getSettings().catch(() => null));
	const bars = $derived(await getBars().catch(() => []));
	const plates = $derived(await getPlateInventory().catch(() => []));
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
	let finishReviewOpen = $state(false);
	let finishEnergy = $state('');
	let finishDifficulty = $state('');
	let finishPain = $state('');
	let finishBodyWeightKg = $state('');
	const scoreOptions = [
		{ value: '', label: 'Not recorded' },
		...[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: `${value} / 5` }))
	];
	const painOptions = [
		{ value: '', label: 'Not recorded' },
		{ value: 'none', label: 'None' },
		{ value: 'mild', label: 'Mild' },
		{ value: 'moderate', label: 'Moderate' },
		{ value: 'severe', label: 'Severe' }
	];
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

	async function finish() {
		const bodyWeight = parseDecimal(finishBodyWeightKg);
		if (
			bodyWeight !== null &&
			(!Number.isFinite(bodyWeight) || bodyWeight <= 0 || bodyWeight > 500)
		) {
			message = 'Enter a valid body weight or leave it blank.';
			return;
		}
		busy = true;
		message = '';
		try {
			await syncQueuedSets();
			if (currentPendingSets.length > 0) {
				message = 'Reconnect so locally saved sets can sync before finishing this workout.';
				return;
			}
			const completed = await finishWorkout({
				energyAfter: finishEnergy === '' ? null : Number(finishEnergy),
				difficulty: finishDifficulty === '' ? null : Number(finishDifficulty),
				painLevel:
					finishPain === '' ? null : (finishPain as 'none' | 'mild' | 'moderate' | 'severe'),
				bodyWeightG: bodyWeight === null ? null : Math.round(bodyWeight * 1000)
			});
			localStorage.removeItem(restTimerStorageKey);
			await clearActiveWorkoutSnapshot();
			await goto(`/train/history/${completed.id}`);
		} catch (error) {
			message = errorMessage(error, 'Could not finish workout.');
		} finally {
			busy = false;
		}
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
		await replaceWorkoutExercise({ sessionExerciseId, exerciseId, reason });
		await invalidateAll();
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
			<header class="flex flex-col gap-1">
				<div class="flex items-center justify-between gap-3">
					<Badge>{serverResult.reachable ? 'ACTIVE SESSION' : 'OFFLINE MIRROR'}</Badge>
					{#if currentPendingSets.length}<Badge variant="secondary"
							>{currentPendingSets.length} queued</Badge
						>{/if}
				</div>
				<h1 class="text-3xl font-semibold tracking-tight">{workout.dayName ?? 'Workout'}</h1>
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
				<Card.Root>
					<Card.Header
						><Card.Title>Today’s exercises</Card.Title><Card.Description
							>{workout.exercises.length} movements</Card.Description
						></Card.Header
					>
					<Card.Content>
						<p class="text-muted-foreground text-sm">Log each set as you complete it.</p>
						{#if workout.exercises.length === 0}
							<Button href="/train/plans" variant="outline" size="sm" class="mt-3"
								>Add exercises to the plan</Button
							>
						{/if}
					</Card.Content>
					<Card.Footer
						><Button class="w-full" disabled={busy} onclick={() => (finishReviewOpen = true)}
							><CheckIcon data-icon="inline-start" />Finish workout</Button
						></Card.Footer
					>
				</Card.Root>
				{#if finishReviewOpen}
					<Card.Root class="border-primary/40">
						<Card.Header>
							<Card.Title>Finish strong</Card.Title>
							<Card.Description>Optional details make future trends more useful.</Card.Description>
						</Card.Header>
						<Card.Content>
							<Field.FieldGroup>
								<Field.FieldGroup class="grid grid-cols-2 gap-3">
									<Field.Field>
										<Field.FieldLabel for="finish-energy">Energy after</Field.FieldLabel>
										<AppSelect
											id="finish-energy"
											options={scoreOptions}
											bind:value={finishEnergy}
										/>
									</Field.Field>
									<Field.Field>
										<Field.FieldLabel for="finish-difficulty">Difficulty</Field.FieldLabel>
										<AppSelect
											id="finish-difficulty"
											options={scoreOptions}
											bind:value={finishDifficulty}
										/>
									</Field.Field>
								</Field.FieldGroup>
								<Field.FieldGroup class="grid grid-cols-2 gap-3">
									<Field.Field>
										<Field.FieldLabel for="finish-pain">Pain</Field.FieldLabel>
										<AppSelect id="finish-pain" options={painOptions} bind:value={finishPain} />
									</Field.Field>
									<Field.Field>
										<Field.FieldLabel for="finish-weight">Body weight (kg)</Field.FieldLabel>
										<Input
											id="finish-weight"
											bind:value={finishBodyWeightKg}
											type="number"
											min="1"
											max="500"
											placeholder="Optional"
										/>
									</Field.Field>
								</Field.FieldGroup>
							</Field.FieldGroup>
						</Card.Content>
						<Card.Footer class="grid grid-cols-2 gap-2">
							<Button variant="outline" disabled={busy} onclick={() => (finishReviewOpen = false)}
								>Keep training</Button
							>
							<Button disabled={busy} onclick={finish}>
								{#if busy}<Spinner data-icon="inline-start" />{:else}<CheckIcon
										data-icon="inline-start"
									/>{/if}Complete workout
							</Button>
						</Card.Footer>
					</Card.Root>
				{/if}
				{#each workout.exercises as exercise}<WorkoutExerciseCard
						{exercise}
						{bars}
						{plates}
						substitutionOptions={workout.substitutionOptions}
						pendingSets={currentPendingSets.filter((set) => set.sessionExerciseId === exercise.id)}
						onLog={saveSet}
						onUpdate={updateSet}
						onDelete={removeSet}
						onSubstitute={substituteExercise}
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
					><Button href="/train" variant="outline">Choose a day</Button></Empty.Content
				></Empty.Root
			>
		{/if}
		{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
		{#if syncMessage}<p class="text-muted-foreground text-center text-xs">{syncMessage}</p>{/if}
	</main>
	{#snippet pending()}<AppLoading label="Loading workout" />{/snippet}
</svelte:boundary>
