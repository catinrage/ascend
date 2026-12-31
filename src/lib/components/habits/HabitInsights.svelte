<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { shiftDay } from '$lib/domain/habits';
	import { percent, type habitReport } from '$lib/domain/habit-report';
	import { cn } from '$lib/utils';
	let { report, today }: { report: ReturnType<typeof habitReport>; today: string } = $props();
	const days = $derived(Array.from({ length: 84 }, (_, i) => shiftDay(today, i - 83)));
	let selected = $state('');
	const detail = $derived(selected || today);
</script>

<Card.Root size="sm">
	<Card.Header>
		<Card.Title>Consistency</Card.Title>
		<Card.Description>Last 12 weeks · Tap a square for details</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-3">
		<div class="grid grid-flow-col grid-cols-12 grid-rows-7 gap-1">
			{#each days as day, index (day)}
				{@const count = report.days[day]}
				{@const label =
					day + ' · ' + (count ? count.done + ' of ' + count.due + ' done' : 'No habits due')}
				<button
					type="button"
					aria-label={label}
					title={label}
					aria-pressed={day === detail}
					style:animation-delay={Math.floor(index / 7) * 22 + 'ms'}
					onclick={() => (selected = day)}
					class={cn(
						'motion-safe:animate-in motion-safe:fade-in-50 motion-safe:zoom-in-75 motion-safe:fill-mode-backwards aspect-square rounded-sm motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:scale-110',
						!count
							? 'bg-muted'
							: count.done === 0
								? 'bg-destructive/35'
								: count.done === count.due
									? 'bg-highlight'
									: percent(count) >= 50
										? 'bg-highlight/65'
										: 'bg-highlight/30',
						day === detail && 'ring-foreground ring-offset-card ring-1 ring-offset-1'
					)}
				></button>
			{/each}
		</div>
		<p class="text-sm" aria-live="polite">
			{detail} · {report.days[detail]
				? report.days[detail].done + ' of ' + report.days[detail].due + ' done'
				: 'No habits due'}
		</p>
		<p class="text-muted-foreground text-xs">
			Gray · off &nbsp; Red · none &nbsp; Green · partial to complete
		</p>
	</Card.Content>
</Card.Root>
<Card.Root size="sm">
	<Card.Header
		><Card.Title>Weekly report</Card.Title><Card.Description
			>Last 7 days compared with the previous 7</Card.Description
		></Card.Header
	>
	<Card.Content class="flex flex-col gap-3">
		<p class="text-2xl font-semibold tabular-nums">
			{report.week.due ? percent(report.week) + '%' : '—'}
			<span class="text-muted-foreground text-sm"
				>{report.week.done} of {report.week.due} · previously {report.previous.due
					? percent(report.previous) + '%'
					: '—'}</span
			>
		</p>
		{#each report.insights as insight (insight)}<p class="text-sm">{insight}</p>{/each}
		<Button href="/assistant?habits" variant="outline">Ask Ascend about my habits</Button>
	</Card.Content>
</Card.Root>
<Card.Root size="sm">
	<Card.Header
		><Card.Title>Personal records</Card.Title><Card.Description
			>{report.xp} XP earned from habits</Card.Description
		></Card.Header
	>
	<Card.Content class="flex flex-col gap-2 text-sm">
		<p>
			{report.perfect} perfect {report.perfect === 1 ? 'day' : 'days'} · {report.weeks} perfect {report.weeks ===
			1
				? 'week'
				: 'weeks'}
		</p>
		<p>Longest perfect streak · {report.longest} {report.longest === 1 ? 'day' : 'days'}</p>
		{#if report.bestMonth}<p>
				Best month · {report.bestMonth[0]} at {percent(report.bestMonth[1])}%
			</p>{/if}
		<Button variant="outline" href="/achievements">View badges and level</Button>
	</Card.Content>
</Card.Root>
