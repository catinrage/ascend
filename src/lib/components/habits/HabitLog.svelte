<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import * as Field from '$lib/components/ui/field';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { Input } from '$lib/components/ui/input';
	import { defaults, reasons, type HabitEntry } from '$lib/schemas/habits';
	import type { HabitStats } from '$lib/domain/habits';
	import { simple, formatGoal, measured } from '$lib/domain/habit-templates';
	let {
		save,
		busy,
		message
	}: {
		save: (id: string, day: string, done: boolean, entry?: HabitEntry) => Promise<boolean>;
		busy: boolean;
		message: string;
	} = $props();
	let open = $state(false),
		slipForm = $state(false),
		slips = $state(1),
		trigger = $state(''),
		day = $state(''),
		habit = $state.raw<HabitStats>(),
		value = $state<number>(),
		items = $state<string[]>([]);
	const c = $derived(habit?.schedules.findLast((s) => s.startsOn <= day)?.config ?? defaults);
	export function show(h: HabitStats, date: string) {
		habit = h;
		day = date;
		const entry = h.entries[date];
		slips = entry?.slips ?? 1;
		trigger = entry?.trigger ?? '';
		slipForm = !!entry?.slips;
		value = entry?.value ?? 0;
		items = entry?.items?.map(String) ?? [];
		open = true;
	}
	async function submit(done: boolean, entry?: HabitEntry) {
		if (habit && (await save(habit.id, day, done, entry))) open = false;
	}
</script>

<Dialog.Root bind:open
	><Dialog.Content class="max-h-[90dvh] overflow-y-auto">
		<Dialog.Header
			><Dialog.Title class="wrap-anywhere">{habit?.name}</Dialog.Title>
			<Dialog.Description
				>{day} · {formatGoal(c) || 'Check in'}{#if habit?.entries[day]?.reason}
					· {habit.entries[day].reason}{/if}</Dialog.Description
			></Dialog.Header
		>
		{#if c.kind === 'avoid'}
			{#if habit?.status(day) === 'done'}<p class="text-highlight text-sm">Clean day recorded</p>
			{:else}<Button disabled={busy} onclick={() => submit(true)}>Stayed clear</Button>{/if}
			{#if slipForm}
				<Field.Group>
					<Field.Field
						><Field.Label for="slips">Slips on this day</Field.Label>
						<Input type="number" id="slips" min="1" max="9999" step="1" bind:value={slips} />
					</Field.Field>
					<Field.Field
						><Field.Label for="trigger">What triggered it? (optional)</Field.Label>
						<Input
							id="trigger"
							maxlength={160}
							placeholder="Bored after dinner"
							bind:value={trigger}
						/>
						<Field.Description
							>Saving a slip resets your clean streak. You can start again tomorrow.</Field.Description
						>
					</Field.Field>
				</Field.Group>
				<Button
					variant="outline"
					disabled={busy || !Number.isInteger(slips) || slips < 1 || slips > 9999}
					onclick={() => submit(false, { slips, trigger })}>Save slip count</Button
				>
			{:else}<Button variant="outline" onclick={() => (slipForm = true)}>Had a slip</Button>{/if}
		{:else if measured(c.kind)}
			<Field.Field
				><Field.Label for="progress"
					>Total for this day {c.kind === 'duration' ? '(minutes)' : c.unit}</Field.Label
				>
				<Input
					id="progress"
					type="number"
					min="0"
					step={c.kind === 'counter' ? 1 : 'any'}
					bind:value
				/>
				<div class="flex gap-2">
					{#each c.kind === 'duration' ? [1, 5, 10] : c.kind !== 'counter' && c.target < 5 ? [0.25, 0.5, 1] : c.target >= 1000 ? [100, 500, 1000] : [1, 5, 10] as amount (amount)}
						<Button variant="outline" class="flex-1" onclick={() => (value = (value ?? 0) + amount)}
							>+{amount}</Button
						>
					{/each}
				</div>
				{#if c.minimum}<Field.Description
						>Mini goal {c.minimum} · Full goal {c.target}</Field.Description
					>{/if}
			</Field.Field>
			<Button
				disabled={busy ||
					value === undefined ||
					value < 0 ||
					(c.kind === 'counter' && !Number.isInteger(value))}
				onclick={() => submit(true, { value })}>Save progress</Button
			>
		{:else if c.kind === 'checklist'}
			<ToggleGroup.Root
				variant="outline"
				type="multiple"
				orientation="vertical"
				aria-label="Tasks"
				class="w-full"
				bind:value={items}
			>
				{#each c.items as task, i (i)}<ToggleGroup.Item
						value={String(i)}
						class="h-auto min-h-11 w-full justify-start whitespace-normal"
						><span class:text-highlight={items.includes(String(i))}
							>{items.includes(String(i)) ? '✓' : '○'} {task}</span
						></ToggleGroup.Item
					>{/each}
			</ToggleGroup.Root>
			<Button disabled={busy} onclick={() => submit(true, { items: items.map(Number) })}
				>Save {items.length} of {c.items.length}</Button
			>
		{:else if simple(c.kind) && habit?.status(day) !== 'done'}
			<Button disabled={busy} onclick={() => submit(true)}>Mark complete</Button>
		{:else if c.kind === 'auto'}<p class="text-muted-foreground text-sm">
				Automatic progress comes from your original log. Edit it there to correct this day.
			</p>{/if}
		{#if habit?.status(day) !== 'done' && c.kind !== 'avoid'}
			<Field.Set
				><Field.Legend>Missed or taking a break?</Field.Legend>
				<div class="flex flex-wrap gap-2">
					{#each reasons as reason (reason)}
						<Button
							size="sm"
							variant="outline"
							disabled={busy || (reason === 'Freeze' && !habit?.freezes)}
							onclick={() => submit(true, { reason })}
							>{reason}{#if reason === 'Freeze'}
								({habit?.freezes}){/if}</Button
						>
					{/each}
				</div>
				<Field.Description
					>Recovery and freezes protect the streak. Other reasons record a miss. Earn a freeze every
					7 completions, up to 2.</Field.Description
				>
			</Field.Set>
		{/if}
		{#if habit?.entries[day] || (c.kind !== 'auto' && habit?.status(day) === 'done')}<Button
				variant="ghost"
				disabled={busy}
				onclick={() => submit(false)}>Clear entry</Button
			>{/if}
		{#if message}<p class="text-destructive text-sm" role="alert">{message}</p>{/if}
	</Dialog.Content></Dialog.Root
>
