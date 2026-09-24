<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { goto } from '$app/navigation';
	import CalendarCheckIcon from '@lucide/svelte/icons/calendar-check';
	import CalendarClockIcon from '@lucide/svelte/icons/calendar-clock';
	import HistoryIcon from '@lucide/svelte/icons/history';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import XIcon from '@lucide/svelte/icons/x';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import ListGroup from '$lib/components/list/ListGroup.svelte';
	import ListRow from '$lib/components/list/ListRow.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { Switch } from '$lib/components/ui/switch';
	import { Textarea } from '$lib/components/ui/textarea';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { createPlan, getPlans } from '$lib/features/training/training.remote';

	const plans = $derived(await getPlans());
	const current = $derived(plans.filter((plan) => plan.status === 'active'));
	const upcoming = $derived(plans.filter((plan) => plan.status === 'draft'));
	const past = $derived(
		plans.filter((plan) => plan.status !== 'active' && plan.status !== 'draft')
	);

	// svelte-ignore state_referenced_locally
	let formOpen = $state(plans.length === 0);
	let name = $state('');
	let dayCount = $state('4');
	// svelte-ignore state_referenced_locally
	let startNow = $state(current.length === 0);
	let coachNotes = $state('');
	let saving = $state(false);
	let message = $state('');

	function describe(plan: (typeof plans)[number]) {
		const sessions =
			plan.completedSessions === 0
				? 'no workouts yet'
				: `${plan.completedSessions} ${plan.completedSessions === 1 ? 'workout' : 'workouts'}`;
		return `${plan.dayCount} ${plan.dayCount === 1 ? 'day' : 'days'} per week · ${sessions}`;
	}

	async function create() {
		if (!name.trim()) return void (message = 'Name the plan, e.g. "Month 2".');
		saving = true;
		message = '';
		try {
			const plan = await createPlan({
				name,
				dayCount: Number(dayCount),
				activate: startNow,
				coachNotes: coachNotes.trim() || null
			});
			await goto(`/train/plans/${plan.id}`);
		} catch (error) {
			message = errorMessage(error, 'Could not create the plan.');
		} finally {
			saving = false;
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-6 p-4">
		<header class="flex items-end justify-between gap-3">
			<div class="flex flex-col gap-1">
				<Badge variant="outline">TRAINING</Badge>
				<h1 class="text-3xl font-semibold tracking-tight">Plans</h1>
				<p class="text-muted-foreground text-sm">
					Enter each program your coach sends. Old ones stay in your history.
				</p>
			</div>
			{#if plans.length}
				<Button
					size="sm"
					variant={formOpen ? 'secondary' : 'default'}
					aria-expanded={formOpen}
					onclick={() => (formOpen = !formOpen)}
				>
					{#if formOpen}<XIcon data-icon="inline-start" />Close{:else}<PlusIcon
							data-icon="inline-start"
						/>New{/if}
				</Button>
			{/if}
		</header>

		{#if formOpen}
			<Card.Root>
				<Card.Header>
					<Card.Title>New plan</Card.Title>
					<Card.Description>You'll add the exercises for each day next.</Card.Description>
				</Card.Header>
				<Card.Content>
					<Field.FieldGroup>
						<Field.Field>
							<Field.FieldLabel for="new-plan-name">Plan name</Field.FieldLabel>
							<Input id="new-plan-name" bind:value={name} placeholder="Month 1" maxlength={120} />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel>Training days per week</Field.FieldLabel>
							<ToggleGroup.Root
								type="single"
								variant="outline"
								value={dayCount}
								onValueChange={(value) => value && (dayCount = value)}
								aria-label="Training days per week"
								class="w-full"
							>
								{#each ['1', '2', '3', '4', '5', '6', '7'] as count (count)}
									<ToggleGroup.Item value={count} class="flex-1">{count}</ToggleGroup.Item>
								{/each}
							</ToggleGroup.Root>
						</Field.Field>
						<Field.Field orientation="horizontal">
							<Field.FieldContent>
								<Field.FieldLabel for="new-plan-start">Start it now</Field.FieldLabel>
								<Field.FieldDescription>
									{current.length
										? `Replaces ${current[0].name} as your current plan.`
										: 'Today will show its first workout.'}
								</Field.FieldDescription>
							</Field.FieldContent>
							<Switch id="new-plan-start" bind:checked={startNow} />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="new-plan-notes"
								>Coach notes <span class="text-muted-foreground">optional</span></Field.FieldLabel
							>
							<Textarea
								id="new-plan-notes"
								bind:value={coachNotes}
								maxlength={3000}
								placeholder="Progression rules, deload week…"
							/>
						</Field.Field>
					</Field.FieldGroup>
				</Card.Content>
				<Card.Footer class="flex flex-col items-stretch gap-2">
					<Button disabled={saving} onclick={create}>
						{#if saving}<Spinner data-icon="inline-start" />{/if}Create plan
					</Button>
					{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
				</Card.Footer>
			</Card.Root>
		{/if}

		{#if current.length}
			<ListGroup title="Current">
				{#each current as plan (plan.id)}
					<ListRow
						href={`/train/plans/${plan.id}`}
						icon={CalendarCheckIcon}
						tone="primary"
						label={plan.name}
						description={describe(plan)}
					/>
				{/each}
			</ListGroup>
		{/if}
		{#if upcoming.length}
			<ListGroup title="Upcoming" description="Ready to start when your coach says so.">
				{#each upcoming as plan (plan.id)}
					<ListRow
						href={`/train/plans/${plan.id}`}
						icon={CalendarClockIcon}
						label={plan.name}
						description={describe(plan)}
					/>
				{/each}
			</ListGroup>
		{/if}
		{#if past.length}
			<ListGroup title="Past">
				{#each past as plan (plan.id)}
					<ListRow
						href={`/train/plans/${plan.id}`}
						icon={HistoryIcon}
						label={plan.name}
						description={describe(plan)}
					/>
				{/each}
			</ListGroup>
		{/if}
	</main>

	{#snippet pending()}
		<AppLoading label="Loading plans" />
	{/snippet}
</svelte:boundary>
