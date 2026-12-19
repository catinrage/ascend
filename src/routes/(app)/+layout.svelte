<script lang="ts">
	import { onMount } from 'svelte';
	import AppUpdatePrompt from '$lib/components/AppUpdatePrompt.svelte';
	import BottomNav from '$lib/components/BottomNav.svelte';
	import MiniRestTimer from '$lib/components/MiniRestTimer.svelte';
	import NetworkStatus from '$lib/components/NetworkStatus.svelte';
	import { mountOfflineWorkoutSync } from '$lib/client/offline/workoutSync.svelte';

	let { children } = $props();
	const isLocalDb = typeof __ASCEND_LOCAL_DB__ !== 'undefined' && __ASCEND_LOCAL_DB__;

	onMount(() => {
		const stopSync = mountOfflineWorkoutSync();
		if (typeof __ASCEND_LOCAL_DB__ !== 'undefined' && __ASCEND_LOCAL_DB__) {
			let stopMobile: (() => void) | undefined;
			let disposed = false;
			void import('$lib/mobile/lifecycle').then(({ mountMobileLifecycle }) => {
				if (disposed) return;
				stopMobile = mountMobileLifecycle();
			});
			return () => {
				disposed = true;
				stopMobile?.();
				stopSync();
			};
		}
		return stopSync;
	});

	// Each top-level block of a page's <main> rises in, one after another, when the page mounts.
	// Data refreshes keep the same elements, so they do not replay the entrance.
	const pageEntrance = [
		'motion-safe:[&>main>*:not([data-stagger])]:animate-in motion-safe:[&>main>*:not([data-stagger])]:fade-in motion-safe:[&>main>*:not([data-stagger])]:slide-in-from-bottom-3',
		'motion-safe:[&>main>*:not([data-stagger])]:animation-duration-[380ms] motion-safe:[&>main>*:not([data-stagger])]:ease-out motion-safe:[&>main>*:not([data-stagger])]:fill-mode-both',
		'[&>main>*:nth-child(2)]:delay-60 [&>main>*:nth-child(3)]:delay-120 [&>main>*:nth-child(4)]:delay-180',
		'[&>main>*:nth-child(5)]:delay-240 [&>main>*:nth-child(6)]:delay-300 [&>main>*:nth-child(n+7)]:delay-360',
		// A page can mark an inner wrapper with data-stagger to stagger that wrapper's children instead.
		'motion-safe:[&>main>[data-stagger]>*]:animate-in motion-safe:[&>main>[data-stagger]>*]:fade-in motion-safe:[&>main>[data-stagger]>*]:slide-in-from-bottom-3',
		'motion-safe:[&>main>[data-stagger]>*]:animation-duration-[380ms] motion-safe:[&>main>[data-stagger]>*]:ease-out motion-safe:[&>main>[data-stagger]>*]:fill-mode-both',
		'[&>main>[data-stagger]>*:nth-child(1)]:delay-60 [&>main>[data-stagger]>*:nth-child(2)]:delay-120 [&>main>[data-stagger]>*:nth-child(3)]:delay-180',
		'[&>main>[data-stagger]>*:nth-child(4)]:delay-240 [&>main>[data-stagger]>*:nth-child(5)]:delay-300 [&>main>[data-stagger]>*:nth-child(n+6)]:delay-360'
	].join(' ');
</script>

<div
	class="mx-auto w-full max-w-md pt-[env(safe-area-inset-top)] pb-[calc(6rem+env(safe-area-inset-bottom))] print:max-w-none print:pt-0 print:pb-0 {pageEntrance}"
>
	<div class="print:hidden"><NetworkStatus /></div>
	{#if isLocalDb}
		<div class="print:hidden"><AppUpdatePrompt /></div>
	{/if}
	{@render children()}
</div>
<div class="print:hidden">
	<MiniRestTimer />
	<BottomNav />
</div>
