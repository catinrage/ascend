<script lang="ts">
	import { onMount } from 'svelte';
	import PauseIcon from '@lucide/svelte/icons/pause';
	import PlayIcon from '@lucide/svelte/icons/play';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import RotateCcwIcon from '@lucide/svelte/icons/rotate-ccw';
	import StopwatchIcon from '@lucide/svelte/icons/clock-3';
	import TimerResetIcon from '@lucide/svelte/icons/timer-reset';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import {
		advanceIntervalTimer,
		extendTimer,
		formatClock,
		intervalRemainingMs,
		pauseIntervalTimer,
		pauseStopwatch,
		pauseTimer,
		remainingMs,
		resumeIntervalTimer,
		resumeStopwatch,
		resumeTimer,
		startIntervalTimer,
		startStopwatch,
		startTimer,
		stopwatchElapsedMs,
		type IntervalTimerState,
		type StopwatchState,
		type TimerState
	} from '$lib/domain/timer';
	import { getSettings } from '$lib/features/settings/settings.remote';

	const storageKey = 'ascend:rest-timer';
	const stopwatchStorageKey = 'ascend:stopwatch';
	const intervalStorageKey = 'ascend:interval-timer';
	const presets = [60, 90, 120];
	const settings = $derived(await getSettings());
	let mode = $state<'rest' | 'stopwatch' | 'interval'>('rest');
	let duration = $state('90');
	let timer = $state<TimerState | null>(null);
	let stopwatch = $state<StopwatchState | null>(null);
	let intervalTimer = $state<IntervalTimerState | null>(null);
	let workSeconds = $state('30');
	let intervalRestSeconds = $state('30');
	let rounds = $state('10');
	let now = $state(Date.now());
	let ready = $state(false);
	let message = $state('');
	const remaining = $derived(timer ? remainingMs(timer, now) : 0);
	const isPaused = $derived(timer?.pausedAt != null);
	const isComplete = $derived(timer != null && remaining === 0);
	const durationSeconds = $derived(Number(duration));
	const stopwatchElapsed = $derived(stopwatch ? stopwatchElapsedMs(stopwatch, now) : 0);
	const intervalRemaining = $derived(intervalTimer ? intervalRemainingMs(intervalTimer, now) : 0);
	const intervalPaused = $derived(intervalTimer?.pausedAt != null);
	let audioContext: AudioContext | null = null;
	let wakeLock: { release: () => Promise<void>; released?: boolean } | null = null;

	async function primeAlerts() {
		if (settings.timerSound !== 1) return;
		audioContext ??= new AudioContext();
		if (audioContext.state === 'suspended') await audioContext.resume();
	}

	function alertTransition() {
		if (settings.timerVibration === 1 && 'vibrate' in navigator) {
			navigator.vibrate([180, 90, 180]);
		}
		if (settings.timerSound !== 1) return;
		try {
			audioContext ??= new AudioContext();
			const oscillator = audioContext.createOscillator();
			const gain = audioContext.createGain();
			oscillator.frequency.value = 880;
			gain.gain.setValueAtTime(0.12, audioContext.currentTime);
			gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.35);
			oscillator.connect(gain).connect(audioContext.destination);
			oscillator.start();
			oscillator.stop(audioContext.currentTime + 0.35);
		} catch {
			// Audio is a progressive enhancement and can be blocked by the browser.
		}
	}

	async function requestWakeLock() {
		if (settings.wakeLockDuringWorkout !== 1 || document.visibilityState !== 'visible') return;
		const wakeLockApi = (
			navigator as Navigator & {
				wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
			}
		).wakeLock;
		if (!wakeLockApi || (wakeLock && !wakeLock.released)) return;
		try {
			wakeLock = await wakeLockApi.request('screen');
		} catch {
			wakeLock = null;
		}
	}

	async function releaseWakeLock() {
		if (!wakeLock) return;
		await wakeLock.release().catch(() => undefined);
		wakeLock = null;
	}

	function syncWakeLock() {
		const restRunning = timer !== null && timer.pausedAt === null && remainingMs(timer, now) > 0;
		const stopwatchRunning = stopwatch?.startedAt != null;
		const intervalsRunning =
			intervalTimer !== null &&
			intervalTimer.phase !== 'complete' &&
			intervalTimer.pausedAt === null;
		if (restRunning || stopwatchRunning || intervalsRunning) void requestWakeLock();
		else void releaseWakeLock();
	}

	function save(next: TimerState | null) {
		timer = next;
		if (next) localStorage.setItem(storageKey, JSON.stringify(next));
		else localStorage.removeItem(storageKey);
	}

	function start(seconds = durationSeconds) {
		if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600) {
			message = 'Choose a rest time between 1 second and 60 minutes.';
			return;
		}
		message = '';
		duration = String(seconds);
		now = Date.now();
		save(startTimer(seconds * 1000, now));
		void primeAlerts();
		syncWakeLock();
	}

	function pauseOrResume() {
		if (!timer || isComplete) return;
		now = Date.now();
		save(isPaused ? resumeTimer(timer, now) : pauseTimer(timer, now));
		syncWakeLock();
	}

	function clear() {
		message = '';
		save(null);
		syncWakeLock();
	}

	function saveStopwatch(next: StopwatchState | null) {
		stopwatch = next;
		if (next) localStorage.setItem(stopwatchStorageKey, JSON.stringify(next));
		else localStorage.removeItem(stopwatchStorageKey);
	}

	function toggleStopwatch() {
		now = Date.now();
		if (!stopwatch) saveStopwatch(startStopwatch(now));
		else if (stopwatch.startedAt === null) saveStopwatch(resumeStopwatch(stopwatch, now));
		else saveStopwatch(pauseStopwatch(stopwatch, now));
		syncWakeLock();
	}

	function clearStopwatch() {
		saveStopwatch(null);
		syncWakeLock();
	}

	function saveInterval(next: IntervalTimerState | null) {
		intervalTimer = next;
		if (next) localStorage.setItem(intervalStorageKey, JSON.stringify(next));
		else localStorage.removeItem(intervalStorageKey);
	}

	function beginIntervals() {
		const work = Number(workSeconds);
		const rest = Number(intervalRestSeconds);
		const count = Number(rounds);
		if (
			!Number.isInteger(work) ||
			work < 1 ||
			!Number.isInteger(rest) ||
			rest < 0 ||
			!Number.isInteger(count) ||
			count < 1 ||
			count > 100
		) {
			message = 'Use valid work, rest, and round values.';
			return;
		}
		message = '';
		now = Date.now();
		saveInterval(startIntervalTimer(work * 1000, rest * 1000, count, now));
		void primeAlerts();
		syncWakeLock();
	}

	function pauseOrResumeInterval() {
		if (!intervalTimer || intervalTimer.phase === 'complete') return;
		now = Date.now();
		saveInterval(
			intervalPaused
				? resumeIntervalTimer(intervalTimer, now)
				: pauseIntervalTimer(intervalTimer, now)
		);
		syncWakeLock();
	}

	function clearIntervalTimer() {
		saveInterval(null);
		syncWakeLock();
	}

	onMount(() => {
		const stored = localStorage.getItem(storageKey);
		if (stored) {
			try {
				const parsed = JSON.parse(stored) as TimerState;
				if (Number.isFinite(parsed.endsAt) && Number.isFinite(parsed.durationMs)) timer = parsed;
			} catch {
				localStorage.removeItem(storageKey);
			}
		}
		for (const [key, assign] of [
			[stopwatchStorageKey, (value: unknown) => (stopwatch = value as StopwatchState)],
			[intervalStorageKey, (value: unknown) => (intervalTimer = value as IntervalTimerState)]
		] as const) {
			const storedValue = localStorage.getItem(key);
			if (storedValue) {
				try {
					assign(JSON.parse(storedValue));
				} catch {
					localStorage.removeItem(key);
				}
			}
		}
		ready = true;
		syncWakeLock();
		const tick = window.setInterval(() => {
			const nextNow = Date.now();
			const restWasRunning = timer ? remainingMs(timer, now) > 0 : false;
			now = nextNow;
			if (timer && restWasRunning && remainingMs(timer, nextNow) === 0) {
				alertTransition();
				syncWakeLock();
			}
			if (intervalTimer) {
				const previousPhase = intervalTimer.phase;
				const previousRound = intervalTimer.round;
				const advanced = advanceIntervalTimer(intervalTimer, nextNow);
				if (advanced.phase !== previousPhase || advanced.round !== previousRound) {
					saveInterval(advanced);
					alertTransition();
					if (advanced.phase === 'complete') syncWakeLock();
				}
			}
		}, 250);
		const handleVisibility = () => {
			if (document.visibilityState === 'visible') syncWakeLock();
		};
		document.addEventListener('visibilitychange', handleVisibility);
		return () => {
			window.clearInterval(tick);
			document.removeEventListener('visibilitychange', handleVisibility);
			void releaseWakeLock();
		};
	});
</script>

<main class="flex flex-col gap-5 p-4">
	<header class="flex flex-col gap-1">
		<Badge>TRAINING TOOL</Badge>
		<h1 class="text-3xl font-semibold tracking-tight">Timers</h1>
		<p class="text-muted-foreground text-sm">Rest, pace, and condition without leaving Ascend.</p>
	</header>
	<div class="bg-muted/50 grid grid-cols-3 gap-1 rounded-xl p-1">
		<Button variant={mode === 'rest' ? 'secondary' : 'ghost'} onclick={() => (mode = 'rest')}
			>Rest</Button
		>
		<Button
			variant={mode === 'stopwatch' ? 'secondary' : 'ghost'}
			onclick={() => (mode = 'stopwatch')}>Stopwatch</Button
		>
		<Button
			variant={mode === 'interval' ? 'secondary' : 'ghost'}
			onclick={() => (mode = 'interval')}>Intervals</Button
		>
	</div>

	{#if mode === 'rest'}
		<Card.Root class="overflow-hidden">
			<Card.Header class="items-center text-center">
				<Card.Description
					>{isPaused
						? 'Paused'
						: isComplete
							? 'Ready for the next set'
							: timer
								? 'Resting'
								: 'Set your interval'}</Card.Description
				>
				<Card.Title class="font-mono text-6xl tracking-tighter tabular-nums"
					>{formatClock(remaining)}</Card.Title
				>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				{#if timer && !isComplete}
					<Button class="w-full" size="lg" onclick={pauseOrResume}>
						{#if isPaused}<PlayIcon data-icon="inline-start" />Resume rest{:else}<PauseIcon
								data-icon="inline-start"
							/>Pause rest{/if}
					</Button>
				{:else}
					<Button class="w-full" size="lg" onclick={() => start()} disabled={!ready}>
						<PlayIcon data-icon="inline-start" />{isComplete ? 'Start another rest' : 'Start rest'}
					</Button>
				{/if}
				{#if timer}
					<Button class="w-full" variant="outline" onclick={clear}>
						<RotateCcwIcon data-icon="inline-start" />Clear timer
					</Button>
				{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title>Rest length</Card.Title>
				<Card.Description>Use a quick interval or make this timer your own.</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				<div class="grid grid-cols-3 gap-2">
					{#each presets as preset}
						<Button
							variant={durationSeconds === preset ? 'secondary' : 'outline'}
							onclick={() => start(preset)}>{`${preset / 60} min`}</Button
						>
					{/each}
				</div>
				<Field.Field>
					<Field.FieldLabel for="duration">Custom seconds</Field.FieldLabel>
					<Input
						id="duration"
						bind:value={duration}
						type="number"
						min="1"
						max="3600"
						inputmode="numeric"
					/>
				</Field.Field>
			</Card.Content>
			<Card.Footer>
				<Button class="w-full" variant="outline" onclick={() => start()} disabled={!ready}>
					<TimerResetIcon data-icon="inline-start" />Set custom timer
				</Button>
			</Card.Footer>
		</Card.Root>

		{#if timer && !isComplete}
			<div class="flex self-center rounded-lg border p-1">
				<Button variant="ghost" size="sm" onclick={() => timer && save(extendTimer(timer, 15_000))}>
					<PlusIcon data-icon="inline-start" />15 seconds
				</Button>
				<Button variant="ghost" size="sm" onclick={() => timer && save(extendTimer(timer, 30_000))}>
					<PlusIcon data-icon="inline-start" />30 seconds
				</Button>
			</div>
		{/if}
	{:else if mode === 'stopwatch'}
		<Card.Root class="overflow-hidden">
			<Card.Header class="items-center text-center">
				<Card.Description
					>{stopwatch?.startedAt ? 'Timing now' : stopwatch ? 'Paused' : 'Ready'}</Card.Description
				>
				<Card.Title class="font-mono text-6xl tracking-tighter tabular-nums">
					{formatClock(stopwatchElapsed)}
				</Card.Title>
			</Card.Header>
			<Card.Content class="flex flex-col gap-3">
				<Button class="w-full" size="lg" onclick={toggleStopwatch}>
					{#if stopwatch?.startedAt}<PauseIcon data-icon="inline-start" />Pause{:else}<PlayIcon
							data-icon="inline-start"
						/>{stopwatch ? 'Resume' : 'Start'}{/if}
				</Button>
				{#if stopwatch}
					<Button class="w-full" variant="outline" onclick={clearStopwatch}>
						<RotateCcwIcon data-icon="inline-start" />Reset stopwatch
					</Button>
				{/if}
			</Card.Content>
		</Card.Root>
		<Card.Root size="sm">
			<Card.Content class="flex items-center gap-3 py-4">
				<StopwatchIcon />
				<p class="text-muted-foreground text-sm">
					The stopwatch survives navigation and browser suspension.
				</p>
			</Card.Content>
		</Card.Root>
	{:else}
		<Card.Root class="overflow-hidden">
			<Card.Header class="items-center text-center">
				<Card.Description>
					{intervalTimer
						? intervalTimer.phase === 'complete'
							? 'Intervals complete'
							: `${intervalTimer.phase.toUpperCase()} · round ${intervalTimer.round} of ${intervalTimer.totalRounds}`
						: 'Configure a work/rest circuit'}
				</Card.Description>
				<Card.Title class="font-mono text-6xl tracking-tighter tabular-nums">
					{formatClock(intervalRemaining)}
				</Card.Title>
			</Card.Header>
			<Card.Content class="flex flex-col gap-3">
				{#if intervalTimer && intervalTimer.phase !== 'complete'}
					<Button class="w-full" size="lg" onclick={pauseOrResumeInterval}>
						{#if intervalPaused}<PlayIcon data-icon="inline-start" />Resume{:else}<PauseIcon
								data-icon="inline-start"
							/>Pause{/if}
					</Button>
				{:else}
					<Button class="w-full" size="lg" onclick={beginIntervals}>
						<PlayIcon data-icon="inline-start" />Start intervals
					</Button>
				{/if}
				{#if intervalTimer}
					<Button class="w-full" variant="outline" onclick={clearIntervalTimer}>
						<RotateCcwIcon data-icon="inline-start" />Reset intervals
					</Button>
				{/if}
			</Card.Content>
		</Card.Root>
		<Card.Root>
			<Card.Header>
				<Card.Title>Interval recipe</Card.Title>
				<Card.Description>Alternate work and rest with absolute-time accuracy.</Card.Description>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup class="grid grid-cols-3 gap-3">
					<Field.Field>
						<Field.FieldLabel for="interval-work">Work</Field.FieldLabel>
						<Input id="interval-work" bind:value={workSeconds} min="1" type="number" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="interval-rest">Rest</Field.FieldLabel>
						<Input id="interval-rest" bind:value={intervalRestSeconds} min="0" type="number" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="interval-rounds">Rounds</Field.FieldLabel>
						<Input id="interval-rounds" bind:value={rounds} min="1" max="100" type="number" />
					</Field.Field>
				</Field.FieldGroup>
			</Card.Content>
		</Card.Root>
	{/if}
	{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
</main>
