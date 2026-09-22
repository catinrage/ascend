<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import CalendarCheckIcon from '@lucide/svelte/icons/calendar-check';
	import CalendarDaysIcon from '@lucide/svelte/icons/calendar-days';
	import ListRestartIcon from '@lucide/svelte/icons/list-restart';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import * as Field from '$lib/components/ui/field';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { Spinner } from '$lib/components/ui/spinner';
	import {
		getActivePlanScheduleData,
		savePlanSchedule
	} from '$lib/features/training/training.remote';

	const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const schedule = $derived(await getActivePlanScheduleData());
	let scheduleMode = $state<'sequential' | 'weekly'>('sequential');
	let selections = $state<Record<string, string>>({});
	let initializedPlanId = $state<string | null>(null);
	let saving = $state(false);
	let message = $state('');

	$effect(() => {
		if (!schedule || schedule.plan.id === initializedPlanId) return;
		scheduleMode = schedule.plan.scheduleMode as 'sequential' | 'weekly';
		selections = Object.fromEntries(
			schedule.days.map((day) => [
				day.id,
				String(schedule.slots.find((slot) => slot.planDayId === day.id)?.weekday ?? '')
			])
		);
		initializedPlanId = schedule.plan.id;
	});

	async function save() {
		if (!schedule) return;
		message = '';
		const slots = schedule.days.flatMap((day) => {
			const weekday = Number(selections[day.id]);
			return Number.isInteger(weekday) && weekday >= 0 && weekday <= 6
				? [{ planDayId: day.id, weekday }]
				: [];
		});
		saving = true;
		try {
			await savePlanSchedule({ scheduleMode, slots });
			await invalidateAll();
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not save the schedule.';
		} finally {
			saving = false;
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex flex-col gap-1">
			<Badge>TRAINING PLAN</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Calendar</h1>
			<p class="text-muted-foreground text-sm">Choose how Ascend decides what you train next.</p>
		</header>

		{#if schedule}
			<Card.Root>
				<Card.Header>
					<Card.Title>{schedule.plan.name}</Card.Title>
					<Card.Description>One plan is active at a time.</Card.Description>
				</Card.Header>
				<Card.Content class="flex flex-col gap-3">
					<Button
						class="justify-start"
						variant={scheduleMode === 'sequential' ? 'secondary' : 'outline'}
						onclick={() => (scheduleMode = 'sequential')}
					>
						<ListRestartIcon data-icon="inline-start" />Sequential rotation
					</Button>
					<p class="text-muted-foreground text-sm">
						Follow each training day in order. Missed gym days never skip the plan.
					</p>
					<Button
						class="justify-start"
						variant={scheduleMode === 'weekly' ? 'secondary' : 'outline'}
						onclick={() => (scheduleMode = 'weekly')}
					>
						<CalendarCheckIcon data-icon="inline-start" />Weekly schedule
					</Button>
					<p class="text-muted-foreground text-sm">
						Assign your plan days to the days of the week you usually train.
					</p>
				</Card.Content>
			</Card.Root>

			<Card.Root>
				<Card.Header>
					<Card.Title>Expected training days</Card.Title>
					<Card.Description>
						{scheduleMode === 'weekly'
							? 'Today will use this weekly map.'
							: 'Optional dates for your calendar; the rotation remains in control.'}
					</Card.Description>
				</Card.Header>
				<Card.Content>
					<Field.FieldGroup>
						{#each schedule.days as day}
							<Field.Field>
								<Field.FieldLabel for={`day-${day.id}`}>{day.name}</Field.FieldLabel>
								<NativeSelect.Root id={`day-${day.id}`} bind:value={selections[day.id]}>
									<NativeSelect.Option value="">Not scheduled</NativeSelect.Option>
									{#each weekdays as weekday, index}
										<NativeSelect.Option value={String(index)}>{weekday}</NativeSelect.Option>
									{/each}
								</NativeSelect.Root>
							</Field.Field>
						{/each}
					</Field.FieldGroup>
				</Card.Content>
				<Card.Footer>
					<Button class="w-full" disabled={saving} onclick={save}>
						{#if saving}<Spinner data-icon="inline-start" />{/if}<CalendarDaysIcon
							data-icon="inline-start"
						/>Save calendar
					</Button>
				</Card.Footer>
			</Card.Root>
			{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
		{:else}
			<Empty.Root class="border-border border">
				<Empty.Header>
					<Empty.Media variant="icon"><CalendarDaysIcon /></Empty.Media>
					<Empty.Title>Your calendar starts with a plan</Empty.Title>
					<Empty.Description>Create an active plan, then map the days you train.</Empty.Description>
				</Empty.Header>
				<Empty.Content><Button href="/train/plans">Create a plan</Button></Empty.Content>
			</Empty.Root>
		{/if}
	</main>
	{#snippet pending()}<div class="text-muted-foreground p-4 text-sm">
			Loading calendar…
		</div>{/snippet}
</svelte:boundary>
