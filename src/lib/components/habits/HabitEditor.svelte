<script lang="ts">
	import ArchiveIcon from '@lucide/svelte/icons/archive';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import * as Field from '$lib/components/ui/field';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { Input } from '$lib/components/ui/input';
	import { Textarea } from '$lib/components/ui/textarea';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import { WEEKDAY_NAMES } from '$lib/domain/schedule';
	import {
		defaults,
		habitConfig,
		usesWeekdays,
		routines,
		colors,
		icons,
		type HabitConfig
	} from '$lib/schemas/habits';
	import { kindNames, sourceNames, measured } from '$lib/domain/habit-templates';
	import type { HabitStats } from '$lib/domain/habits';
	import { errorMessage } from '$lib/errors';
	import { putHabit } from '$lib/features/habits/habits.remote';
	import { browserTimeZone } from '$lib/features/achievements/time-zone';
	import HabitIcon from './HabitIcon.svelte';
	let { refresh }: { refresh: () => Promise<void> } = $props();
	let open = $state(false),
		editing = $state.raw<HabitStats | null>(null);
	let name = $state(''),
		days = $state<string[]>([]),
		config = $state<HabitConfig>({ ...defaults }),
		tasks = $state('');
	let saving = $state(false),
		message = $state('');
	const options = (values: readonly string[]) =>
		values.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }));
	const labels = (names: Record<string, string>) =>
		Object.entries(names).map(([value, label]) => ({ value, label }));
	export function show(habit: HabitStats | null = null) {
		editing = habit;
		name = habit?.name ?? '';
		days = (habit?.schedule.weekdays ?? '1234560').split('');
		config = { ...(habit?.config ?? defaults) };
		tasks = config.items.join('\n');
		message = '';
		open = true;
	}
	async function save(archive: boolean) {
		if (saving) return;
		message = '';
		const changed = editing?.config.challenge !== config.challenge;
		const result = habitConfig.safeParse(
			archive && editing
				? editing.config
				: {
						...config,
						items:
							config.kind === 'checklist'
								? tasks
										.split('\n')
										.map((s) => s.trim())
										.filter(Boolean)
								: [],
						challengeStart: changed ? undefined : config.challengeStart,
						target: measured(config.kind) || config.kind === 'frequency' ? config.target : 1,
						minimum: measured(config.kind) ? config.minimum : 0,
						max: config.kind === 'range' ? config.max : 9
					}
		);
		if (!result.success) {
			message =
				config.kind === 'checklist'
					? 'Enter 1 to 15 unique tasks, each up to 60 characters.'
					: config.kind === 'frequency'
						? 'Choose 1 to 7 times a week.'
						: 'Check your target, upper limit and smaller minimum.';
			return;
		}
		saving = true;
		try {
			await putHabit({
				id: editing?.id,
				name: archive && editing ? editing.name : name.trim(),
				weekdays:
					archive && editing
						? editing.schedule.weekdays
						: usesWeekdays(config.kind)
							? days.join('')
							: '1234560',
				archived: archive,
				timeZone: browserTimeZone(),
				config: result.data
			});
			await refresh();
			open = false;
		} catch (e) {
			message = errorMessage(e, 'Could not save your habit.');
		} finally {
			saving = false;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-h-[90dvh] overflow-y-auto p-4">
		<Dialog.Header>
			<Dialog.Title>{editing ? 'Edit habit' : 'New habit'}</Dialog.Title>
			<Dialog.Description
				>{editing
					? 'Changes apply from today. Archive to pause and keep your history.'
					: 'Choose a habit to build or a behavior to avoid.'}</Dialog.Description
			>
		</Dialog.Header>
		<form
			class="flex flex-col gap-5"
			onsubmit={(e) => {
				e.preventDefault();
				void save(false);
			}}
		>
			<Field.Group class="gap-4">
				<ToggleGroup.Root
					type="single"
					class="w-full"
					variant="outline"
					aria-label="Habit goal"
					value={config.kind === 'avoid' ? 'avoid' : 'build'}
					onValueChange={(choice) => {
						if (choice === 'avoid') {
							config.kind = 'avoid';
						}
						if (choice === 'build' && config.kind === 'avoid') config.kind = 'check';
					}}
				>
					<ToggleGroup.Item class="flex-1" value="build"
						><span class:text-highlight={config.kind !== 'avoid'}>Build a habit</span
						></ToggleGroup.Item
					>
					<ToggleGroup.Item class="flex-1" value="avoid"
						><span class:text-highlight={config.kind === 'avoid'}>Avoid a habit</span
						></ToggleGroup.Item
					>
				</ToggleGroup.Root>
				{#if config.kind === 'avoid'}<Field.Description
						>Check in every day. Log a clear day or a slip. A slip resets your streak immediately.
						An unlogged day ends it at midnight without counting as a slip.</Field.Description
					>{/if}
				<Field.Field
					><Field.Label for="habit-name">Habit name</Field.Label>
					<div class="flex items-center gap-2">
						<HabitIcon {config} /><Input
							id="habit-name"
							maxlength={80}
							required
							placeholder={config.kind === 'avoid' ? 'Late-night scrolling' : 'Evening walk'}
							bind:value={name}
						/>
					</div>
				</Field.Field>
				<div class="grid gap-3" class:grid-cols-2={config.kind !== 'avoid'}>
					{#if config.kind !== 'avoid'}
						<Field.Field
							><Field.Label for="kind">Tracking</Field.Label><AppSelect
								id="kind"
								bind:value={config.kind}
								options={labels(kindNames).filter(({ value }) => value !== 'avoid')}
							/></Field.Field
						>
					{/if}
					<Field.Field
						><Field.Label for="routine"
							>{config.kind === 'avoid' ? 'Check-in time' : 'Routine'}</Field.Label
						><AppSelect
							id="routine"
							bind:value={config.routine}
							options={options(routines)}
						/></Field.Field
					>
				</div>
				{#if config.kind === 'auto'}
					<Field.Field
						><Field.Label for="source">Complete from</Field.Label><AppSelect
							id="source"
							bind:value={config.source}
							options={labels(sourceNames)}
						/></Field.Field
					>
				{:else if config.kind === 'checklist'}
					<Field.Field
						><Field.Label for="tasks">One task per line</Field.Label><Textarea
							id="tasks"
							bind:value={tasks}
							placeholder="Drink water&#10;Stretch"
						/></Field.Field
					>
				{:else if measured(config.kind) || config.kind === 'frequency'}
					<div class="grid grid-cols-2 gap-3">
						<Field.Field
							><Field.Label for="target"
								>{config.kind === 'duration'
									? 'Minutes'
									: config.kind === 'frequency'
										? 'Days per week'
										: config.kind === 'range'
											? 'Lower limit'
											: 'Target'}</Field.Label
							>
							<Input
								id="target"
								type="number"
								step={['frequency', 'counter'].includes(config.kind) ? 1 : 'any'}
								min={['frequency', 'counter'].includes(config.kind) ? 1 : 0.001}
								max={config.kind === 'frequency' ? 7 : 100000000}
								required
								bind:value={config.target}
							/></Field.Field
						>
						{#if config.kind === 'range'}<Field.Field
								><Field.Label for="max">Upper limit</Field.Label><Input
									id="max"
									type="number"
									step="any"
									min={config.target}
									required
									bind:value={config.max}
								/></Field.Field
							>{/if}
						{#if !['duration', 'frequency'].includes(config.kind)}
							<Field.Field
								><Field.Label for="unit">Unit</Field.Label><Input
									id="unit"
									maxlength={20}
									bind:value={config.unit}
									placeholder="steps, L, hours"
								/></Field.Field
							>
						{/if}
						{#if config.kind !== 'frequency'}<Field.Field
								><Field.Label for="minimum">Mini goal</Field.Label><Input
									id="minimum"
									type="number"
									step="any"
									min="0"
									bind:value={config.minimum}
								/><Field.Description>Partial credit only</Field.Description></Field.Field
							>{/if}
					</div>
				{/if}
				{#if usesWeekdays(config.kind)}
					<Field.Set>
						<Field.Legend>Repeat</Field.Legend>
						<ToggleGroup.Root
							type="multiple"
							variant="outline"
							aria-label="Repeat on"
							class="w-full"
							bind:value={days}
						>
							{#each [1, 2, 3, 4, 5, 6, 0] as day (day)}
								<ToggleGroup.Item
									class="min-w-0 flex-1"
									value={String(day)}
									aria-label={WEEKDAY_NAMES[day]}
									><span class:text-highlight={days.includes(String(day))}
										>{WEEKDAY_NAMES[day].slice(0, 2)}</span
									></ToggleGroup.Item
								>
							{/each}
						</ToggleGroup.Root>
						<Field.Description
							>{days.length === 7
								? 'Every day'
								: days.length
									? days.length + ' per week'
									: 'Choose at least one day.'}</Field.Description
						>
					</Field.Set>
				{/if}
				<div class="grid grid-cols-2 gap-3">
					<Field.Field
						><Field.Label for="icon">Icon</Field.Label><AppSelect
							id="icon"
							bind:value={config.icon}
							options={options(icons).map((o) =>
								o.value === 'check' ? { ...o, label: 'Circle' } : o
							)}
						/></Field.Field
					>
					<Field.Field
						><Field.Label for="color">Color</Field.Label><AppSelect
							id="color"
							bind:value={config.color}
							options={options(colors)}
						/></Field.Field
					>
					<Field.Field
						><Field.Label for="category">Category</Field.Label><Input
							id="category"
							maxlength={32}
							placeholder="Health"
							bind:value={config.category}
						/></Field.Field
					>
					<Field.Field
						><Field.Label for="remind">Reminder</Field.Label><Input
							id="remind"
							type="time"
							bind:value={config.remindAt}
						/></Field.Field
					>
				</div>
				{#if config.remindAt}<Field.Description
						>Enable alerts under Habits → Manage.</Field.Description
					>{/if}
				<Field.Field
					><Field.Label for="challenge">Challenge goal</Field.Label>
					<Input
						id="challenge"
						type="number"
						min="0"
						max="365"
						step="1"
						bind:value={config.challenge}
					/>
					<Field.Description
						>Number of successful days. Set 0 to turn off. Changing the goal starts a new challenge.</Field.Description
					>
				</Field.Field>
			</Field.Group>
			{#if message}<p role="alert" class="text-destructive text-sm">{message}</p>{/if}
			<Dialog.Footer>
				{#if editing}<Button variant="ghost" disabled={saving} onclick={() => save(true)}
						><ArchiveIcon data-icon="inline-start" />Archive</Button
					>{/if}
				<Button
					type="submit"
					disabled={saving || !name.trim() || (!days.length && usesWeekdays(config.kind))}
					>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create habit'}</Button
				>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
