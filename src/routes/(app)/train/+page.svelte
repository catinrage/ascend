<script lang="ts">
	import AppLoading from '$lib/components/AppLoading.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { getActiveWorkoutData } from '$lib/features/workouts/workouts.remote';

	const active = $derived(await getActiveWorkoutData());
</script>

<svelte:boundary>
	<main class="flex flex-col gap-4 p-4">
		<h1 class="text-xl font-bold">Train</h1>

		{#if active}
			<Card.Root>
				<Card.Header><Card.Title>Active workout</Card.Title></Card.Header>
				<Card.Content><Button href="/train/active" class="w-full">Resume</Button></Card.Content>
			</Card.Root>
		{/if}

		<Card.Root>
			<Card.Header>
				<Card.Title>Plans</Card.Title>
				<Card.Description>Create and activate the program you are running now.</Card.Description>
			</Card.Header>
			<Card.Content
				><Button href="/train/plans" variant="secondary" class="w-full">View plans</Button
				></Card.Content
			>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title>History</Card.Title>
				<Card.Description>Review your completed sessions, volume, and set count.</Card.Description>
			</Card.Header>
			<Card.Content
				><Button href="/train/history" variant="secondary" class="w-full">View history</Button
				></Card.Content
			>
		</Card.Root>
	</main>

	{#snippet pending()}
		<AppLoading label="Loading training" />
	{/snippet}
</svelte:boundary>
