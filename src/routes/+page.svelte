<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	onMount(async () => {
		try {
			const { getLockStatus } = await import('$lib/features/auth/auth.remote');
			const { unlocked } = await getLockStatus();
			await goto(unlocked ? '/today' : '/unlock', { replaceState: true });
		} catch {
			await goto('/unlock', { replaceState: true });
		}
	});
</script>

<div class="flex min-h-dvh items-center justify-center p-6">
	<p class="text-muted-foreground text-sm">Loading Ascend…</p>
</div>
