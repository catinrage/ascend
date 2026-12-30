<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import FlameIcon from '@lucide/svelte/icons/flame';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { WEEKDAY_NAMES } from '$lib/domain/schedule';
	import { shiftDay, type HabitStats } from '$lib/domain/habits';
	import { cn } from '$lib/utils';

	let {
		habit,
		today,
		busy,
		oncheck,
		onedit
	}: {
		habit: HabitStats;
		today: string;
		busy: boolean;
		oncheck: (day: string, done: boolean) => void;
		onedit: () => void;
	} = $props();

	let weeksBack = $state(0);
	const days = $derived(
		Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6 - weeksBack * 7))
	);
	const date = new Intl.DateTimeFormat(undefined, {
		timeZone: 'UTC',
		month: 'short',
		day: 'numeric'
	});
	const stats = $derived([
		{ label: 'Streak', value: habit.current, flame: true },
		{ label: 'Best', value: habit.best },
		{ label: 'Total', value: habit.total },
		{
			label: '30 days',
			value: habit.recentDue ? Math.round((habit.recentDone * 100) / habit.recentDue) + '%' : '—'
		}
	]);
	const repeats = $derived(
		habit.schedule.weekdays.length === 7
			? 'Every day'
			: [1, 2, 3, 4, 5, 6, 0]
					.filter((n) => habit.schedule.weekdays.includes(String(n)))
					.map((n) => WEEKDAY_NAMES[n].slice(0, 3))
					.join(' · ')
	);
</script>

<Card.Root size="sm">
	<Card.Header>
		<Card.Title class="wrap-anywhere">{habit.name}</Card.Title>
		<Card.Description>{repeats}</Card.Description>
		<Card.Action
			><Button variant="ghost" size="icon" aria-label={`Edit ${habit.name}`} onclick={onedit}
				><PencilIcon /></Button
			></Card.Action
		>
	</Card.Header>
	<Card.Content class="flex flex-col gap-3">
		<dl class="grid grid-cols-4 gap-1 text-center tabular-nums">
			{#each stats as stat (stat.label)}
				<div class="flex flex-col-reverse">
					<dt class="text-muted-foreground text-xs">{stat.label}</dt>
					<dd
						class={cn(
							'flex items-center justify-center gap-1 text-lg font-semibold',
							stat.flame && habit.current > 0 && 'text-highlight'
						)}
					>
						{#if stat.flame}<FlameIcon class="size-4" />{/if}{stat.value}
					</dd>
				</div>
			{/each}
		</dl>
		<div class="flex items-center justify-between border-t pt-2">
			<Button
				variant="ghost"
				size="icon"
				aria-label={`Previous week for ${habit.name}`}
				disabled={days[0] <= habit.firstDay}
				onclick={() => weeksBack++}><ChevronLeftIcon /></Button
			>
			<Button
				variant="ghost"
				size="sm"
				aria-label="Return to the last seven days"
				onclick={() => (weeksBack = 0)}
			>
				{date.format(new Date(days[0]))} – {date.format(new Date(days[6]))}
			</Button>
			<Button
				variant="ghost"
				size="icon"
				aria-label={`Next week for ${habit.name}`}
				disabled={!weeksBack}
				onclick={() => weeksBack--}><ChevronRightIcon /></Button
			>
		</div>
		<div class="grid grid-cols-7 gap-1">
			{#each days as day (day)}
				{@const state = habit.status(day)}
				{@const done = state === 'done'}
				<div class="flex min-w-0 flex-col items-center gap-1">
					<span class={cn('text-xs', day === today ? 'text-highlight' : 'text-muted-foreground')}
						>{WEEKDAY_NAMES[new Date(day).getUTCDay()].slice(0, 2)}</span
					>
					<Button
						variant={done ? 'default' : state === 'off' ? 'ghost' : 'outline'}
						class="h-10 w-full px-0"
						aria-label={`${habit.name}, ${day}, ${state}`}
						aria-pressed={done}
						disabled={busy || state === 'off' || state === 'upcoming'}
						onclick={() => oncheck(day, !done)}
					>
						{#if done}<CheckIcon />{:else if state === 'off'}–{:else}{Number(day.slice(-2))}{/if}
					</Button>
				</div>
			{/each}
		</div>
	</Card.Content>
</Card.Root>
