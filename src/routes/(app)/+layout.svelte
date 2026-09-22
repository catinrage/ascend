<script lang="ts">
	import BottomNav from '$lib/components/BottomNav.svelte';
	import MiniRestTimer from '$lib/components/MiniRestTimer.svelte';
	import NetworkStatus from '$lib/components/NetworkStatus.svelte';

	let { children } = $props();
</script>

<div class="mx-auto w-full max-w-md pb-24 print:max-w-none print:pb-0">
	<div class="print:hidden"><NetworkStatus /></div>
	{@render children()}
</div>
<div class="print:hidden">
	<MiniRestTimer />
	<BottomNav />
</div>
