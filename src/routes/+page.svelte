<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	onMount(() => {
		void goto('/today', { replaceState: true });
	});
</script>

<div class="flex min-h-dvh items-center justify-center p-6">
	<p class="text-muted-foreground text-sm">Loading Ascend…</p>
</div>
