<script lang="ts">
	import AppLoading from '$lib/components/AppLoading.svelte';
	import HabitTracker from '$lib/components/habits/HabitTracker.svelte';
	import { Button } from '$lib/components/ui/button';
	import { errorMessage } from '$lib/errors';
</script>

<main class="flex flex-col gap-5 p-4">
	<svelte:boundary>
		<HabitTracker />
		{#snippet pending()}<AppLoading label="Loading your habits" />{/snippet}
		{#snippet failed(error, reset)}
			<p role="alert">{errorMessage(error, 'Could not load your habits.')}</p>
			<Button variant="outline" onclick={reset}>Try again</Button>
		{/snippet}
	</svelte:boundary>
</main>
