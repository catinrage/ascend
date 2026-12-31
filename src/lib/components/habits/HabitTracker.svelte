<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { widgetTarget } from '$lib/client/habit-widget.svelte';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import FlameIcon from '@lucide/svelte/icons/flame';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import ListChecksIcon from '@lucide/svelte/icons/list-checks';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { Progress } from '$lib/components/ui/progress';
	import { habitStats, localDay, shiftDay, milestones, type HabitStats } from '$lib/domain/habits';
	import { routines, type HabitEntry } from '$lib/schemas/habits';
	import { simple, formatGoal } from '$lib/domain/habit-templates';
	import { habitReport } from '$lib/domain/habit-report';
	import { errorMessage } from '$lib/errors';
	import { browserTimeZone } from '$lib/features/achievements/time-zone';
	import { getHabits, putHabit, setHabitCheckin } from '$lib/features/habits/habits.remote';
	import { getAchievementsData } from '$lib/features/achievements/achievements.remote';
	import { snoozeHabit } from '$lib/client/habit-reminders';
	import HabitEditor from './HabitEditor.svelte';
	import HabitHistory from './HabitHistory.svelte';
	import HabitManage from './HabitManage.svelte';
	import HabitLog from './HabitLog.svelte';
	import HabitInsights from './HabitInsights.svelte';
	import HabitIcon from './HabitIcon.svelte';
	import Summit from '$lib/components/brand/Summit.svelte';
	let { compact = false }: { compact?: boolean } = $props();
	let editor = $state<HabitEditor>(),
		logger = $state<HabitLog>();
	let busy = $state(false),
		message = $state(''),
		tab = $state('Today'),
		menu = $state(''),
		celebrate = $state('');
	let timer: ReturnType<typeof setTimeout>;
	const zone = browserTimeZone();
	let today = $state(localDay(zone));
	const query = $derived(getHabits(zone));
	const data = $derived(await query);
	const habits = $derived(data.histories.map((h) => habitStats(h, today, data.activity)));
	const report = $derived(habitReport(habits, today, data.activity));
	const active = $derived(habits.filter((h) => !h.schedule.archived));
	const archived = $derived(habits.filter((h) => h.schedule.archived));
	const due = $derived(active.filter((h) => h.due));
	const done = $derived(due.filter((h) => h.done).length);
	$effect(() => {
		const target = widgetTarget.pending;
		if (compact || !target || !logger) return;
		widgetTarget.pending = null;
		tab = 'Today';
		today = localDay(zone);
		const habit = due.find((h) => h.id === target.id);
		if (habit) untrack(() => log(habit, today));
	});
	onMount(() => {
		const update = () => {
			const day = localDay(zone);
			if (day !== today) {
				today = day;
				void refresh();
			}
		};
		const changed = (event: MessageEvent) => {
			if (event.data === 'habit-updated') void refresh();
		};
		const interval = setInterval(update, 30000);
		document.addEventListener('visibilitychange', update);
		navigator.serviceWorker?.addEventListener('message', changed);
		return () => {
			clearInterval(interval);
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', update);
			navigator.serviceWorker?.removeEventListener('message', changed);
		};
	});
	async function refresh(jump = false) {
		celebrate = '';
		await query.refresh();
		if (compact && !__ASCEND_LOCAL_DB__)
			await getAchievementsData(zone)
				.refresh()
				.catch(() => {});
		if (jump) tab = 'Today';
	}
	async function update(action: () => Promise<unknown>) {
		if (busy) return false;
		busy = true;
		message = '';
		try {
			await action();
			await refresh();
			return true;
		} catch (e) {
			message = errorMessage(e, 'Could not update your habit.');
			return false;
		} finally {
			busy = false;
		}
	}
	async function check(id: string, day: string, complete: boolean, entry?: HabitEntry) {
		const before = report.xp;
		const ok = await update(() =>
			setHabitCheckin({ id, day, done: complete, entry, timeZone: zone })
		);
		if (ok) {
			menu = '';
			await tick();
			const h = habits.find((h) => h.id === id);
			if (h && report.xp > before) {
				const count = h.streaks[day];
				celebrate =
					(h.challengeDay === day
						? 'Challenge complete!'
						: milestones.includes(count)
							? count + ' in a row!'
							: done === due.length && done
								? 'Perfect day!'
								: 'Habit complete') +
					' +' +
					(report.xp - before) +
					' XP';
				clearTimeout(timer);
				timer = setTimeout(() => (celebrate = ''), 3500);
				navigator.vibrate?.(30);
				if (__ASCEND_LOCAL_DB__)
					void import('@capacitor/haptics').then(({ Haptics }) => Haptics.impact()).catch(() => {});
			}
		}
		return ok;
	}
	function restore(h: HabitStats) {
		return update(() =>
			putHabit({
				id: h.id,
				name: h.name,
				weekdays: h.schedule.weekdays,
				config: h.config,
				archived: false,
				timeZone: zone
			})
		);
	}
	function log(h: HabitStats, day: string) {
		message = '';
		logger?.show(h, day);
	}
	function summary(h: HabitStats) {
		const c = h.config,
			e = h.entries[today];
		if (h.auto) return h.auto.label;
		if (c.kind === 'avoid') {
			if (e?.slips) return e.slips === 1 ? '1 slip logged' : e.slips + ' slips logged';
			return h.done ? 'Stayed clear' : 'Avoid · Log how today went';
		}
		if (e?.reason) return e.reason;
		if (c.kind === 'frequency') return h.weekCount + ' / ' + c.target + ' this week';
		if (c.kind === 'checklist') return (e?.items?.length ?? 0) + ' / ' + c.items.length + ' tasks';
		if (e?.value !== undefined)
			return (
				e.value +
				' / ' +
				formatGoal(c) +
				(c.minimum && e.value >= c.minimum && !h.done ? ' · mini goal met' : '')
			);
		return formatGoal(c) || c.category;
	}
	async function snooze(h: HabitStats, n: number) {
		try {
			await snoozeHabit(
				{
					day: today,
					id: h.id,
					title: h.name,
					body: 'Time for your habit check-in.',
					time: '',
					canCheck: simple(h.config.kind)
				},
				n
			);
			message = 'Snoozed for ' + n + ' minutes.';
			menu = '';
		} catch (e) {
			message = errorMessage(e, 'Could not snooze.');
		}
	}
</script>

{#if !compact}
	<header class="flex items-center justify-between gap-3">
		<div class="flex flex-col gap-1">
			<h1 class="text-3xl font-semibold tracking-tight">Habits</h1>
		</div>
		<Button onclick={() => editor?.show()}><PlusIcon data-icon="inline-start" />New habit</Button>
	</header>
	<HabitEditor bind:this={editor} refresh={() => refresh(true)} />
	<ToggleGroup.Root
		variant="outline"
		type="single"
		class="w-full"
		aria-label="Habit views"
		value={tab}
		onValueChange={(v) => {
			if (v) {
				tab = v;
				message = '';
			}
		}}
	>
		{#each ['Today', 'Insights', 'Manage'] as title (title)}<ToggleGroup.Item
				class="flex-1"
				value={title}><span class:text-highlight={tab === title}>{title}</span></ToggleGroup.Item
			>{/each}
	</ToggleGroup.Root>
{/if}
<HabitLog bind:this={logger} save={check} {busy} {message} />
{#if message}<p role="status" class="text-muted-foreground text-sm">{message}</p>{/if}
{#if tab === 'Insights'}
	<HabitInsights {today} {report} />
{:else if tab === 'Manage'}
	<HabitManage {today} {active} alerts={data.alerts} {refresh} />
{:else}
	{#if active.length}
		<Card.Root size="sm">
			<Card.Header class="items-center">
				<Card.Title class="flex flex-wrap items-center gap-2">
					{compact ? 'Habits' : 'Daily progress'}
					{#if !compact}<Badge variant="secondary">{report.xp} XP</Badge>{/if}
				</Card.Title>
				<Card.Description
					><span aria-live="polite"
						>{#if celebrate}<span
								class="text-highlight motion-safe:animate-in motion-safe:slide-in-from-bottom-1 inline-block text-sm font-semibold"
								>{celebrate}</span
							>
						{:else}{!due.length
								? 'No habits scheduled today'
								: done === due.length
									? 'All done for today'
									: done + ' of ' + due.length + ' done today'}{/if}</span
					></Card.Description
				>
				<Card.Action>
					{#if compact}<Button href="/habits" variant="ghost" size="sm"
							>View habits <ArrowRightIcon data-icon="inline-end" /></Button
						>
					{:else}<Summit
							class="-mr-3 w-32 [--surface:var(--card)] sm:w-48"
							progress={due.length ? done / due.length : 0}
						/>{/if}
				</Card.Action>
			</Card.Header>
			{#if due.length}
				<Card.Content class="flex flex-col gap-3">
					<Progress
						class="*:bg-highlight motion-safe:*:duration-500 motion-reduce:*:transition-none"
						value={done}
						max={due.length}
						aria-label="Today's habits"
					/>
					{#each routines as routine (routine)}
						{@const rows = due.filter((h) => h.config.routine === routine)}
						{#if rows.length}
							<div class="flex flex-col">
								{#if !compact}<h3 class="text-muted-foreground mb-1 text-xs font-medium uppercase">
										{routine}
									</h3>{/if}
								{#each rows as h (h.id)}
									<div class="flex items-center gap-1">
										<Button
											variant="ghost"
											class="h-auto min-h-14 min-w-0 flex-1 justify-start gap-3 px-1"
											disabled={busy}
											aria-pressed={h.done}
											aria-label={h.name}
											onclick={() =>
												simple(h.config.kind) ? check(h.id, today, !h.done) : log(h, today)}
										>
											{#if h.status(today) === 'slip'}<span
													class="text-warning flex size-9 shrink-0 items-center justify-center"
													>{h.entries[today].slips}×</span
												>
											{:else if h.done}<span
													class="text-highlight bg-highlight/10 motion-safe:animate-in motion-safe:zoom-in-50 flex size-9 shrink-0 items-center justify-center rounded-full motion-safe:duration-300"
													><CircleCheckIcon class="size-6" /></span
												>{:else}<HabitIcon config={h.config} />{/if}
											<span
												class="flex min-w-0 flex-1 flex-col gap-0.5 text-left wrap-anywhere whitespace-normal"
												>{h.name}
												{#if summary(h)}<span class="text-muted-foreground text-xs"
														>{summary(h)}</span
													>{/if}
												{#if !h.done && h.config.kind !== 'avoid' && h.lastMiss === shiftDay(today, -1)}<span
														class="text-warning text-xs">Missed yesterday · restart today</span
													>{/if}
											</span>
											{#if h.current}<span
													class="text-highlight flex items-center gap-1 tabular-nums"
													><FlameIcon />{h.current}</span
												>{/if}
										</Button>
										{#if !compact}<Button
												size="icon-sm"
												variant="ghost"
												aria-label={'Options for ' + h.name}
												aria-expanded={menu === h.id}
												onclick={() => (menu = menu === h.id ? '' : h.id)}><Ellipsis /></Button
											>{/if}
									</div>
									{#if menu === h.id}
										<div class="flex flex-wrap gap-1 py-2">
											<Button size="sm" variant="outline" onclick={() => log(h, today)}
												>{h.config.kind === 'avoid' ? 'Check in' : 'Log or skip'}</Button
											>
											<Button size="sm" variant="outline" onclick={() => editor?.show(h)}
												>Edit</Button
											>
											{#if data.alerts.enabled && !h.done && h.status(today) !== 'slip'}
												{#each [15, 30, 60] as n (n)}<Button
														size="sm"
														variant="ghost"
														onclick={() => snooze(h, n)}>Snooze {n}m</Button
													>{/each}
											{/if}
										</div>
									{/if}
								{/each}
							</div>
						{/if}
					{/each}
				</Card.Content>
			{/if}
		</Card.Root>
	{:else if !compact}
		<Empty.Root class="bg-card border-border border">
			<Empty.Header
				><Empty.Media variant="icon"><ListChecksIcon /></Empty.Media>
				<Empty.Title>{archived.length ? 'No active habits' : 'Start a routine'}</Empty.Title>
				<Empty.Description
					>Build your own habit or start with a ready-made routine.</Empty.Description
				>
			</Empty.Header>
			<Empty.Content
				><Button onclick={() => (tab = 'Manage')}>Browse templates</Button></Empty.Content
			>
		</Empty.Root>
	{/if}
	{#if !compact}
		{#if active.length}
			<div class="flex flex-col gap-1">
				<h2 class="text-lg font-semibold">Streaks & history</h2>
				<p class="text-muted-foreground text-sm">
					Tap a date to add or change a check-in.
					{#if active.some((h) => h.config.kind !== 'avoid')}Earn a freeze every 7 completions.{/if}
				</p>
			</div>
			{#each active as habit (habit.id)}
				<HabitHistory
					{habit}
					{today}
					{busy}
					onedit={() => editor?.show(habit)}
					oncheck={(day) => log(habit, day)}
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
						<Button variant="outline" disabled={busy} onclick={() => restore(habit)}>Restore</Button
						>
					</div>
				{/each}
			</details>
		{/if}
	{/if}
{/if}
