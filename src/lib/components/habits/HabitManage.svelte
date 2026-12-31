<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import type { HabitStats } from '$lib/domain/habits';
	import type { HabitAlerts } from '$lib/schemas/habits';
	import { templates } from '$lib/domain/habit-templates';
	import {
		pauseRoutine,
		addRoutine,
		setReminders,
		reorderHabits
	} from '$lib/features/habits/habits.remote';
	import { browserTimeZone } from '$lib/features/achievements/time-zone';
	import { permission } from '$lib/client/habit-reminders';
	import { HabitWidget, widgetAvailable } from '$lib/client/habit-widget.svelte';
	import { lock } from '$lib/client/lock.svelte';
	import PanelsTopLeft from '@lucide/svelte/icons/panels-top-left';
	import { errorMessage } from '$lib/errors';
	import { untrack } from 'svelte';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import Grip from '@lucide/svelte/icons/grip-vertical';
	let {
		active,
		today,
		alerts,
		refresh
	}: {
		active: HabitStats[];
		today: string;
		alerts: HabitAlerts;
		refresh: (jump?: boolean) => Promise<void>;
	} = $props();
	let selected = $state<string[]>([]),
		until = $state(''),
		message = $state(''),
		busy = $state(false),
		drag = $state('');
	let prefs = $state(untrack(() => ({ ...alerts })));
	const zone = browserTimeZone();
	async function pinWidget() {
		const result = await HabitWidget.pin().catch(() => null);
		message = result?.requested
			? ''
			: 'Long-press your home screen, choose Widgets and find Ascend.';
	}
	async function apply(action: () => Promise<unknown>, success: string, jump = false) {
		if (busy) return;
		busy = true;
		message = '';
		try {
			await action();
			await refresh(jump);
			message = success;
		} catch (e) {
			message = errorMessage(e, 'Could not save changes.');
		} finally {
			busy = false;
		}
	}
	function move(from: number, to: number) {
		if (from < 0 || to < 0 || to >= active.length || from === to) return;
		const ids = active.map((h) => h.id);
		ids.splice(to, 0, ids.splice(from, 1)[0]);
		void apply(() => reorderHabits(ids), 'Order saved.');
	}
	async function saveAlerts(enable: boolean) {
		if (enable && !(await permission()))
			throw new Error(
				'Allow notifications in the Android app or an installed web app with push support.'
			);
		return setReminders({ ...prefs, enabled: enable, timeZone: zone });
	}
</script>

{#if message}<p class="bg-card sticky top-2 rounded-xl border p-3 text-sm" role="status">
		{message}
	</p>{/if}
{#if widgetAvailable()}
	<Card.Root size="sm">
		<Card.Header>
			<Card.Title>Home screen widget</Card.Title>
			<Card.Description>
				{lock.enabled
					? 'Your passcode hides habit details on the home screen. Tap the widget to open Ascend.'
					: 'See daily progress and tap a habit to check in. Anyone who can see your home screen can see these habits.'}
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<Button variant="outline" onclick={pinWidget}
				><PanelsTopLeft data-icon="inline-start" />Add to home screen</Button
			>
		</Card.Content>
	</Card.Root>
{/if}
<Card.Root size="sm">
	<Card.Header
		><Card.Title>Routine templates</Card.Title><Card.Description
			>Add a starting routine or challenge, then edit any target.</Card.Description
		></Card.Header
	>
	<Card.Content class="flex flex-col divide-y">
		{#each templates as template (template.title)}
			{@const rows = template.rows.filter(
				(r) => !active.some((h) => h.name === r.name && h.config.challenge === r.config.challenge)
			)}
			<div class="flex items-center justify-between gap-3 py-3">
				<div>
					<p class="text-sm font-medium">{template.title}</p>
					<p class="text-muted-foreground text-xs">
						{template.rows.map((r) => r.name).join(' · ')}
					</p>
				</div>
				<Button
					size="sm"
					variant="outline"
					aria-label={'Add ' + template.title}
					disabled={busy || !rows.length}
					onclick={() =>
						apply(() => addRoutine(rows.map((r) => ({ ...r, timeZone: zone }))), 'Added.', true)}
					>{rows.length ? 'Add' : 'Added'}</Button
				>
			</div>
		{/each}
	</Card.Content>
</Card.Root>
{#if active.length > 1}
	<Card.Root size="sm">
		<Card.Header
			><Card.Title>Order habits</Card.Title><Card.Description
				>Drag or use the arrows. Today groups habits by routine.</Card.Description
			></Card.Header
		>
		<Card.Content>
			<ol>
				{#each active as h, i (h.id)}
					<li
						class="flex items-center gap-2 py-1"
						draggable="true"
						ondragstart={() => (drag = h.id)}
						ondragover={(e) => e.preventDefault()}
						ondrop={(e) => {
							e.preventDefault();
							move(
								active.findIndex((v) => v.id === drag),
								i
							);
							drag = '';
						}}
					>
						<Grip class="text-muted-foreground size-4 shrink-0" /><span
							class="min-w-0 flex-1 text-sm wrap-anywhere">{h.name}</span
						>
						<Button
							variant="ghost"
							size="icon"
							aria-label={'Move up ' + h.name}
							disabled={busy || i === 0}
							onclick={() => move(i, i - 1)}><ArrowUp /></Button
						>
						<Button
							variant="ghost"
							size="icon"
							aria-label={'Move down ' + h.name}
							disabled={busy || i === active.length - 1}
							onclick={() => move(i, i + 1)}><ArrowDown /></Button
						>
					</li>
				{/each}
			</ol>
		</Card.Content>
	</Card.Root>
{/if}
<Card.Root size="sm">
	<Card.Header
		><Card.Title>Reminders · {alerts.enabled ? 'On' : 'Off'}</Card.Title>
		<Card.Description
			>Set individual times in the habit editor. Clear a group time to skip it. Web alerts use your
			subscribed devices.</Card.Description
		>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#each ['morning', 'evening', 'risk'] as key (key)}
			{@const field = key as 'morning' | 'evening' | 'risk'}
			<Field.Field orientation="horizontal"
				><Field.Label for={key}
					>{key === 'risk'
						? 'Streak at risk'
						: key === 'morning'
							? 'Morning routine'
							: 'Evening routine'}</Field.Label
				>
				<Input class="w-32" id={key} type="time" bind:value={prefs[field]} />
			</Field.Field>
		{/each}
		<Button disabled={busy} onclick={() => apply(() => saveAlerts(true), 'Reminders saved.')}
			>{alerts.enabled ? 'Save reminders' : 'Enable reminders'}</Button
		>
		{#if alerts.enabled}<Button
				variant="ghost"
				disabled={busy}
				onclick={() => apply(() => saveAlerts(false), 'Reminders off.')}>Turn off</Button
			>{/if}
	</Card.Content>
</Card.Root>
{#if active.length}
	<Card.Root size="sm">
		<Card.Header
			><Card.Title>Vacation mode</Card.Title><Card.Description
				>Pause selected habits through a date, or resume today.</Card.Description
			></Card.Header
		>
		<Card.Content class="flex flex-col gap-3">
			<ToggleGroup.Root
				type="multiple"
				class="w-full"
				variant="outline"
				bind:value={selected}
				orientation="vertical"
				aria-label="Habits to pause"
			>
				{#each active as h (h.id)}<ToggleGroup.Item
						class="h-auto min-h-10 w-full whitespace-normal"
						value={h.id}
						><span class:text-highlight={selected.includes(h.id)}
							>{selected.includes(h.id) ? '✓ ' : ''}{h.name}{h.config.vacationUntil >= today
								? ' · paused'
								: ''}</span
						></ToggleGroup.Item
					>{/each}
			</ToggleGroup.Root>
			<Field.Field
				><Field.Label for="until">Through</Field.Label><Input
					id="until"
					type="date"
					min={today}
					bind:value={until}
				/></Field.Field
			>
			<Button
				disabled={busy || !selected.length || !until || until < today}
				onclick={() =>
					apply(
						() => pauseRoutine({ ids: selected, until, timeZone: zone }),
						'Paused through ' + until,
						true
					)}>Pause selected</Button
			>
			<Button
				variant="outline"
				disabled={busy || !selected.length}
				onclick={() =>
					apply(() => pauseRoutine({ ids: selected, until: '', timeZone: zone }), 'Resumed.', true)}
				>Resume selected</Button
			>
		</Card.Content>
	</Card.Root>
{/if}
