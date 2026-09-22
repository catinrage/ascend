<script lang="ts">
	import { onMount } from 'svelte';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';

	let online = $state(true);

	onMount(() => {
		const update = () => (online = navigator.onLine);
		update();
		window.addEventListener('online', update);
		window.addEventListener('offline', update);
		return () => {
			window.removeEventListener('online', update);
			window.removeEventListener('offline', update);
		};
	});
</script>

{#if !online}
	<div
		class="bg-secondary text-secondary-foreground sticky top-0 flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium"
	>
		<WifiOffIcon />Offline · workout sets stay on this device until connection returns
	</div>
{/if}
