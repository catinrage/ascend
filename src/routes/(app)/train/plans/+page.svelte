<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CalendarCheckIcon from '@lucide/svelte/icons/calendar-check';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { createPlan, getPlans } from '$lib/features/training/training.remote';

	const plans = $derived(await getPlans());
	let name = $state('');
	let dayName = $state('Day 1');
	let saving = $state(false);
	let message = $state('');

	async function save() {
		message = '';
		if (!name.trim() || !dayName.trim()) {
			message = 'Enter a plan and first workout name.';
			return;
		}
		saving = true;
		try {
			await createPlan({ name, dayName });
			name = '';
			message = 'Plan is active and ready for its exercises.';
			await invalidateAll();
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not create plan.';
		} finally {
			saving = false;
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">TRAINING</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Plans</h1>
			<p class="text-muted-foreground text-sm">
				Start with your coach's program, then make it yours set by set.
			</p>
		</header>

		<Card.Root>
			<Card.Header>
				<Card.Title>Create an active plan</Card.Title>
				<Card.Description
					>Your current active plan is archived when this one begins.</Card.Description
				>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="plan-name">Plan name</Field.FieldLabel>
						<Input id="plan-name" bind:value={name} placeholder="e.g. Autumn strength block" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="plan-day">First workout</Field.FieldLabel>
						<Input id="plan-day" bind:value={dayName} placeholder="e.g. Upper A" />
					</Field.Field>
					<Field.Field>
						<Button class="w-full" disabled={saving} onclick={save}>
							{#if saving}<Spinner data-icon="inline-start" />{/if}
							{saving ? 'Creating…' : 'Create active plan'}
							<ArrowRightIcon data-icon="inline-end" />
						</Button>
					</Field.Field>
				</Field.FieldGroup>
				{#if message}<p class="text-muted-foreground mt-3 text-sm">{message}</p>{/if}
			</Card.Content>
		</Card.Root>

		{#if plans.length}
			<Card.Root>
				<Card.Header><Card.Title>Your plans</Card.Title></Card.Header>
				<Card.Content class="p-0">
					<ul class="divide-border divide-y">
						{#each plans as plan}
							<li class="flex items-center justify-between gap-3 px-6 py-4">
								<div class="flex flex-col gap-1">
									<span class="font-medium">{plan.name}</span><span
										class="text-muted-foreground text-xs">{plan.scheduleMode} schedule</span
									>
								</div>
								<Badge variant={plan.status === 'active' ? 'default' : 'secondary'}
									>{plan.status}</Badge
								>
							</li>
						{/each}
					</ul>
				</Card.Content>
			</Card.Root>
		{:else}
			<Empty.Root class="border-border border">
				<Empty.Header
					><Empty.Media variant="icon"><CalendarCheckIcon /></Empty.Media><Empty.Title
						>No plans yet</Empty.Title
					><Empty.Description>Create your first plan to put a workout on Today.</Empty.Description
					></Empty.Header
				>
			</Empty.Root>
		{/if}
	</main>

	{#snippet pending()}<div class="text-muted-foreground p-4 text-sm">Loading plans…</div>{/snippet}
</svelte:boundary>
