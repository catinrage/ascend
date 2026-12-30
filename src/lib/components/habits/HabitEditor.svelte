<script lang="ts">
	import ArchiveIcon from '@lucide/svelte/icons/archive';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import * as ToggleGroup from '$lib/components/ui/toggle-group';
	import { WEEKDAY_NAMES } from '$lib/domain/schedule';
	import type { HabitStats } from '$lib/domain/habits';
	import { errorMessage } from '$lib/errors';
	import { putHabit } from '$lib/features/habits/habits.remote';
	import { browserTimeZone } from '$lib/features/achievements/time-zone';

	let { refresh }: { refresh: () => Promise<void> } = $props();
	let open = $state(false);
	let editing = $state<HabitStats | null>(null);
	let name = $state('');
	let days = $state<string[]>([]);
	let saving = $state(false);
	let message = $state('');

	export function show(habit: HabitStats | null = null) {
		editing = habit;
		name = habit?.name ?? '';
		days = (habit?.schedule.weekdays ?? '1234560').split('');
		message = '';
		open = true;
	}

	async function save(archive: boolean) {
		if (saving) return;
		saving = true;
		message = '';
		try {
			await putHabit({
				id: editing?.id,
				name: archive && editing ? editing.name : name.trim(),
				weekdays: archive && editing ? editing.schedule.weekdays : days.join(''),
				archived: archive,
				timeZone: browserTimeZone()
			});
			await refresh();
			open = false;
		} catch (error) {
			message = errorMessage(error, 'Could not save your habit.');
		} finally {
			saving = false;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-h-[90dvh] overflow-y-auto p-4">
		<Dialog.Header>
			<Dialog.Title>{editing ? 'Edit habit' : 'New habit'}</Dialog.Title>
			<Dialog.Description>
				{editing
					? 'Changes apply from today. Archiving pauses the streak and keeps your history.'
					: 'Pick the days that count toward your streak.'}
			</Dialog.Description>
		</Dialog.Header>
		<form
			class="flex flex-col gap-6"
			onsubmit={(event) => {
				event.preventDefault();
				void save(false);
			}}
		>
			<Field.Group>
				<Field.Field>
					<Field.Label for="habit-name">Habit name</Field.Label>
					<Input
						id="habit-name"
						placeholder="Stretch for 10 minutes"
						maxlength={80}
						required
						bind:value={name}
					/>
				</Field.Field>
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
							>
								<span class:text-highlight={days.includes(String(day))}
									>{WEEKDAY_NAMES[day].slice(0, 2)}</span
								>
							</ToggleGroup.Item>
						{/each}
					</ToggleGroup.Root>
					<Field.Description
						>{days.length === 7
							? 'Every day'
							: days.length
								? days.length + (days.length === 1 ? ' day a week' : ' days a week')
								: 'Choose at least one day.'}</Field.Description
					>
				</Field.Set>
			</Field.Group>
			{#if message}<p role="alert" class="text-destructive text-sm">{message}</p>{/if}
			<Dialog.Footer>
				{#if editing}
					<Button variant="ghost" disabled={saving} onclick={() => save(true)}
						><ArchiveIcon data-icon="inline-start" />Archive</Button
					>
				{/if}
				<Button type="submit" disabled={saving || !name.trim() || !days.length}>
					{saving ? 'Saving…' : editing ? 'Save changes' : 'Create habit'}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
