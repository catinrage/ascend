<script lang="ts">
	import BottomNav from '$lib/components/BottomNav.svelte';

	let { children } = $props();
</script>

<div class="mx-auto w-full max-w-md pb-24">
	{@render children()}
</div>
<BottomNav />
