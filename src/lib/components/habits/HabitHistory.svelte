<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import FlameIcon from '@lucide/svelte/icons/flame';
	import FlagIcon from '@lucide/svelte/icons/flag';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { WEEKDAY_NAMES } from '$lib/domain/schedule';
	import { milestones, shiftDay, type HabitStats } from '$lib/domain/habits';
	import { cn } from '$lib/utils';
	import { formatGoal } from '$lib/domain/habit-templates';
	import { Progress } from '$lib/components/ui/progress';
	import HabitIcon from './HabitIcon.svelte';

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
	const next = $derived(milestones.find((n) => n > habit.current));
	const days = $derived(
		Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6 - weeksBack * 7))
	);
	const date = new Intl.DateTimeFormat(undefined, {
		timeZone: 'UTC',
		month: 'short',
		day: 'numeric'
	});
	const stats = $derived([
		{
			label: habit.config.kind === 'avoid' ? 'Clean' : 'Streak',
			value: habit.current,
			flame: true
		},
		{ label: 'Best', value: habit.best },
		{
			label: habit.config.kind === 'avoid' ? 'Clear days' : 'Total',
			value: habit.config.kind === 'avoid' ? habit.cleanDays : habit.total
		},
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
		<Card.Title class="flex items-center gap-2 wrap-anywhere"
			><HabitIcon config={habit.config} />{habit.name}</Card.Title
		>
		<Card.Description
			>{habit.config.category
				? habit.config.category + ' · '
				: ''}{#if habit.config.kind === 'avoid'}Avoidance · Daily check-in{:else}{habit.config
					.kind === 'frequency'
					? formatGoal(habit.config)
					: repeats} · {habit.freezes} freezes{/if}</Card.Description
		>
		<Card.Action
			><Button variant="ghost" size="icon" aria-label={`Edit ${habit.name}`} onclick={onedit}
				><PencilIcon /></Button
			></Card.Action
		>
	</Card.Header>
	<Card.Content class="flex flex-col gap-3">
		{#if habit.config.challenge}
			<p class="text-sm">
				{habit.challengeDay ? 'Challenge complete!' : 'Challenge'} · {Math.min(
					habit.config.challenge,
					habit.challengeCount
				)} / {habit.config.challenge} days
			</p>
			<Progress
				aria-label="Challenge"
				value={Math.min(habit.config.challenge, habit.challengeCount)}
				max={habit.config.challenge}
			/>
		{/if}
		{#if habit.config.vacationUntil >= today}<p class="text-muted-foreground text-sm">
				Paused through {habit.config.vacationUntil}
			</p>{/if}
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
		{#if next && !habit.config.challenge && habit.current}
			<div class="text-muted-foreground flex items-center gap-2 text-xs">
				<Progress
					class="*:bg-highlight min-w-8 flex-1 motion-safe:*:duration-500 motion-reduce:*:transition-none"
					aria-label="Streak milestone"
					value={habit.current}
					max={next}
				/>
				<FlagIcon class="text-highlight size-3.5" />
				{next - habit.current} more to reach {next}
			</div>
		{/if}
		{#if habit.config.kind === 'avoid'}
			<details>
				<summary class="cursor-pointer text-sm"
					>Last 30 days · {habit.recentSlips}
					{habit.recentSlips === 1 ? 'slip' : 'slips'} · {habit.unlogged} unlogged</summary
				>
				{#if habit.slipDays.length}<p class="text-muted-foreground mt-3 text-xs">
						All recorded slips
					</p>{/if}
				{#each [...habit.slipDays].reverse() as date (date)}
					<div class="flex items-center justify-between gap-2 border-b py-2 text-sm">
						<p class="min-w-0 wrap-anywhere">
							{date} · {habit.entries[date].slips}×
							{#if habit.entries[date].trigger}<span class="text-muted-foreground block"
									>{habit.entries[date].trigger}</span
								>{/if}
						</p>
						<Button variant="ghost" size="sm" onclick={() => oncheck(date, false)}>Edit</Button>
					</div>
				{:else}<p class="text-muted-foreground py-2 text-sm">No slips logged.</p>{/each}
			</details>
		{/if}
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
						>{habit.config.kind === 'avoid'
							? Number(day.slice(-2))
							: WEEKDAY_NAMES[new Date(day).getUTCDay()].slice(0, 2)}</span
					>
					<Button
						variant={done
							? 'default'
							: state === 'slip'
								? 'destructive'
								: state === 'off'
									? 'ghost'
									: 'outline'}
						class="h-10 w-full px-0"
						aria-label={`${habit.name}, ${day}, ${state}`}
						aria-pressed={done}
						disabled={busy || state === 'off' || state === 'upcoming'}
						onclick={() => oncheck(day, !done)}
					>
						{#if state === 'slip'}{habit.entries[day]
								.slips}×{:else if state === 'unlogged'}?{:else if done}<CheckIcon
							/>{:else if state === 'off'}–{:else if state === 'frozen'}❄{:else if state === 'recovery'}R{:else if state === 'partial'}◐{:else if habit.config.kind === 'avoid'}<PlusIcon
							/>{:else}{Number(day.slice(-2))}{/if}
					</Button>
				</div>
			{/each}
		</div>
	</Card.Content>
</Card.Root>
