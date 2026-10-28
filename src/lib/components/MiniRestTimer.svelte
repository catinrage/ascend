<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TimerIcon from '@lucide/svelte/icons/timer';
	import { Button } from '$lib/components/ui/button';
	import { extendTimer, formatClock, remainingMs, type TimerState } from '$lib/domain/timer';
	import { timerAlert } from '$lib/client/alerts';
	import { pushEnabled } from '$lib/client/push';
	import { scheduleRestAlert } from '$lib/features/push/push.remote';
	import { getSettings } from '$lib/features/settings/settings.remote';

	const storageKey = 'ascend:rest-timer';
	let timer = $state<TimerState | null>(null);
	let now = $state(Date.now());
	const remaining = $derived(timer ? remainingMs(timer, now) : 0);
	const hiddenOnCurrentPage = $derived(
		page.url.pathname.startsWith('/timers') || page.url.pathname.startsWith('/train/active')
	);

	let alertSettings = $state<{ timerSound: number; timerVibration: number } | null>(null);
	let lockScreenAlerts = false;

	function refresh() {
		const before = timer && !hiddenOnCurrentPage ? remainingMs(timer, now) : 0;
		now = Date.now();
		const stored = localStorage.getItem(storageKey);
		if (!stored) {
			timer = null;
			return;
		}
		try {
			timer = JSON.parse(stored) as TimerState;
			// A rest running out while another page is open still chimes.
			if (before > 0 && remainingMs(timer, now) === 0) timerAlert(alertSettings);
		} catch {
			localStorage.removeItem(storageKey);
			timer = null;
		}
	}

	function addTime(extraMs: number) {
		if (!timer) return;
		const next = extendTimer(timer, extraMs);
		localStorage.setItem(storageKey, JSON.stringify(next));
		timer = next;
		if (lockScreenAlerts) {
			scheduleRestAlert({
				endsAt: next.endsAt,
				title: 'Rest is over',
				body: 'Time for your next set.'
			}).catch(() => undefined);
		}
	}

	onMount(() => {
		getSettings()
			.then((settings) => (alertSettings = settings))
			.catch(() => undefined);
		void pushEnabled().then((enabled) => (lockScreenAlerts = enabled));
		refresh();
		const interval = window.setInterval(refresh, 500);
		return () => window.clearInterval(interval);
	});
</script>

{#if timer && remaining > 0 && !hiddenOnCurrentPage}
	<div
		class="pointer-events-none fixed right-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] left-0 z-40 mx-auto w-full max-w-md px-4"
	>
		<div
			class="bg-card/95 border-border pointer-events-auto flex items-center justify-between gap-3 rounded-xl border p-2 shadow-lg backdrop-blur"
		>
			<a href="/timers" class="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1">
				<div
					class="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-lg"
				>
					<TimerIcon />
				</div>
				<div class="flex min-w-0 flex-col">
					<span class="text-muted-foreground text-[0.65rem] font-semibold tracking-wider">REST</span
					>
					<span class="font-mono text-lg leading-none tabular-nums">{formatClock(remaining)}</span>
				</div>
			</a>
			<div class="flex gap-1">
				<Button variant="outline" size="sm" onclick={() => addTime(15_000)}>
					<PlusIcon data-icon="inline-start" />15s
				</Button>
				<Button variant="outline" size="sm" onclick={() => addTime(30_000)}>30s</Button>
			</div>
		</div>
	</div>
{/if}
