<script lang="ts">
	import { onMount } from 'svelte';
	import PauseIcon from '@lucide/svelte/icons/pause';
	import PlayIcon from '@lucide/svelte/icons/play';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import RotateCcwIcon from '@lucide/svelte/icons/rotate-ccw';
	import TimerResetIcon from '@lucide/svelte/icons/timer-reset';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import {
		extendTimer,
		formatClock,
		pauseTimer,
		remainingMs,
		resumeTimer,
		startTimer,
		type TimerState
	} from '$lib/domain/timer';

	const storageKey = 'ascend:rest-timer';
	const presets = [60, 90, 120];
	let duration = $state('90');
	let timer = $state<TimerState | null>(null);
	let now = $state(Date.now());
	let ready = $state(false);
	let message = $state('');
	const remaining = $derived(timer ? remainingMs(timer, now) : 0);
	const isPaused = $derived(timer?.pausedAt != null);
	const isComplete = $derived(timer != null && remaining === 0);
	const durationSeconds = $derived(Number(duration));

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
	}

	function pauseOrResume() {
		if (!timer || isComplete) return;
		now = Date.now();
		save(isPaused ? resumeTimer(timer, now) : pauseTimer(timer, now));
	}

	function clear() {
		message = '';
		save(null);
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
		ready = true;
		const interval = window.setInterval(() => (now = Date.now()), 250);
		return () => window.clearInterval(interval);
	});
</script>

<main class="flex flex-col gap-5 p-4">
	<header class="flex flex-col gap-1">
		<Badge>TRAINING TOOL</Badge>
		<h1 class="text-3xl font-semibold tracking-tight">Rest timer</h1>
		<p class="text-muted-foreground text-sm">Stay in the rhythm between your working sets.</p>
	</header>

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
		<Button
			class="self-center"
			variant="ghost"
			size="sm"
			onclick={() => timer && save(extendTimer(timer, 30_000))}
		>
			<PlusIcon data-icon="inline-start" />Add 30 seconds
		</Button>
	{/if}
	{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
</main>
