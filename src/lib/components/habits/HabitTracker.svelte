<script lang="ts">
	import { onMount } from 'svelte';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CircleIcon from '@lucide/svelte/icons/circle';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import FlameIcon from '@lucide/svelte/icons/flame';
	import ListChecksIcon from '@lucide/svelte/icons/list-checks';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import { Progress } from '$lib/components/ui/progress';
	import { habitStats, localDay, type HabitStats } from '$lib/domain/habits';
	import { errorMessage } from '$lib/errors';
	import { browserTimeZone } from '$lib/features/achievements/time-zone';
	import { getHabits, putHabit, setHabitCheckin } from '$lib/features/habits/habits.remote';
	import HabitEditor from './HabitEditor.svelte';
	import HabitHistory from './HabitHistory.svelte';

	let { compact = false }: { compact?: boolean } = $props();
	let editor = $state<HabitEditor>();
	let busy = $state(false);
	let message = $state('');
	let today = $state(localDay(browserTimeZone()));
	const query = $derived(getHabits());
	const histories = $derived(await query);
	const habits = $derived(histories.map((habit) => habitStats(habit, today)));
	const active = $derived(habits.filter((h) => !h.schedule.archived));
	const archived = $derived(habits.filter((h) => h.schedule.archived));
	const due = $derived(active.filter((h) => h.due));
	const done = $derived(due.filter((h) => h.done).length);

	onMount(() => {
		const update = () => {
			today = localDay(browserTimeZone());
		};
		const timer = setInterval(update, 30000);
		document.addEventListener('visibilitychange', update);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', update);
		};
	});

	async function update(action: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		message = '';
		try {
			await action();
			await query.refresh();
		} catch (error) {
			message = errorMessage(error, 'Could not update your habit.');
		} finally {
			busy = false;
		}
	}

	function check(id: string, day: string, done: boolean) {
		return update(() => setHabitCheckin({ id, day, done, timeZone: browserTimeZone() }));
	}

	function restore(habit: HabitStats) {
		return update(() =>
			putHabit({
				id: habit.id,
				name: habit.name,
				weekdays: habit.schedule.weekdays,
				archived: false,
				timeZone: browserTimeZone()
			})
		);
	}
</script>

{#if !compact}
	<header class="flex items-center justify-between gap-3">
		<div class="flex flex-col gap-1">
			<Badge variant="outline">TRACKING</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Habits</h1>
		</div>
		{#if active.length}
			<Button onclick={() => editor?.show()}><PlusIcon data-icon="inline-start" />New habit</Button>
		{/if}
	</header>
	<HabitEditor bind:this={editor} refresh={() => query.refresh()} />
{/if}

{#if active.length}
	<Card.Root size="sm">
		<Card.Header>
			<Card.Title>{compact ? 'Habits' : 'Today'}</Card.Title>
			<Card.Description>
				<span aria-live="polite">
					{#if !due.length}No habits scheduled today{:else if done === due.length}All done for today{:else}{done}
						of {due.length} done today{/if}
				</span>
			</Card.Description>
			{#if compact}
				<Card.Action
					><Button href="/habits" variant="ghost" size="sm"
						>View habits <ArrowRightIcon data-icon="inline-end" /></Button
					></Card.Action
				>
			{/if}
		</Card.Header>
		{#if due.length}
			<Card.Content class="flex flex-col gap-2">
				<Progress value={done} max={due.length} aria-label="Today's habits" />
				<div class="flex flex-col divide-y">
					{#each due as habit (habit.id)}
						<Button
							variant="ghost"
							class="h-auto min-h-12 w-full justify-start gap-3 px-1"
							disabled={busy}
							aria-pressed={habit.done}
							aria-label={habit.name}
							onclick={() => check(habit.id, today, !habit.done)}
						>
							<span class="shrink-0">
								{#if habit.done}<CircleCheckIcon class="text-highlight size-5" />{:else}<CircleIcon
										class="text-muted-foreground size-5"
									/>{/if}
							</span>
							<span class="min-w-0 flex-1 text-left wrap-anywhere whitespace-normal"
								>{habit.name}</span
							>
							{#if habit.current}
								<span class="text-highlight flex items-center gap-1 tabular-nums"
									><FlameIcon />{habit.current}</span
								>
							{/if}
						</Button>
					{/each}
				</div>
			</Card.Content>
		{/if}
	</Card.Root>
{:else if !compact}
	<Empty.Root class="bg-card border-border border">
		<Empty.Header>
			<Empty.Media variant="icon"><ListChecksIcon /></Empty.Media>
			<Empty.Title>{archived.length ? 'No active habits' : 'Start a habit'}</Empty.Title>
			<Empty.Description
				>Try a walk after dinner or a morning stretch. Choose your days and check in on Today.</Empty.Description
			>
		</Empty.Header>
		<Empty.Content>
			<Button onclick={() => editor?.show()}><PlusIcon data-icon="inline-start" />New habit</Button>
		</Empty.Content>
	</Empty.Root>
{/if}

{#if message}<p role="alert" class="text-destructive text-sm">{message}</p>{/if}

{#if !compact}
	{#if active.length}
		<div class="flex flex-col gap-1">
			<h2 class="text-lg font-semibold">Streaks & history</h2>
			<p class="text-muted-foreground text-sm">
				Each scheduled check-in adds one to your streak. Off days don’t count. Tap a date to log or
				undo it.
			</p>
		</div>
		{#each active as habit (habit.id)}
			<HabitHistory
				{habit}
				{today}
				{busy}
				onedit={() => editor?.show(habit)}
				oncheck={(day, done) => check(habit.id, day, done)}
			/>
		{/each}
	{/if}
	{#if archived.length}
		<details>
			<summary class="cursor-pointer py-3 font-medium">Archived ({archived.length})</summary>
			{#each archived as habit (habit.id)}
				<div class="flex items-center justify-between gap-2 border-t py-3">
					<div class="min-w-0">
						<p class="text-sm font-medium wrap-anywhere">{habit.name}</p>
						<p class="text-muted-foreground text-xs">
							Best streak {habit.best} · {habit.total} total
						</p>
					</div>
					<Button variant="outline" disabled={busy} onclick={() => restore(habit)}>Restore</Button>
				</div>
			{/each}
		</details>
	{/if}
{/if}
