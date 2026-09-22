<script lang="ts">
	import { untrack } from 'svelte';
	import ActivityIcon from '@lucide/svelte/icons/activity';
	import SaveIcon from '@lucide/svelte/icons/save';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { Spinner } from '$lib/components/ui/spinner';

	type ReadinessInput = {
		energyBefore: number | null;
		sleepHours: number | null;
		soreness: number | null;
		motivation: number | null;
		notes: string | null;
	};

	let {
		values,
		onSave
	}: {
		values: ReadinessInput;
		onSave: (input: ReadinessInput) => Promise<void>;
	} = $props();

	const initialValues = untrack(() => values);
	let energy = $state(initialValues.energyBefore?.toString() ?? '');
	let sleep = $state(initialValues.sleepHours?.toString() ?? '');
	let soreness = $state(initialValues.soreness?.toString() ?? '');
	let motivation = $state(initialValues.motivation?.toString() ?? '');
	let notes = $state(initialValues.notes ?? '');
	let saving = $state(false);
	let message = $state('');

	function optionalNumber(value: string) {
		return value === '' ? null : Number(value);
	}

	async function save() {
		saving = true;
		message = '';
		try {
			await onSave({
				energyBefore: optionalNumber(energy),
				sleepHours: optionalNumber(sleep),
				soreness: optionalNumber(soreness),
				motivation: optionalNumber(motivation),
				notes: notes.trim() || null
			});
			message = 'Session details saved.';
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not save session details.';
		} finally {
			saving = false;
		}
	}
</script>

<Card.Root size="sm">
	<Card.Header>
		<div class="flex items-center gap-3">
			<div
				class="bg-secondary text-secondary-foreground flex size-9 items-center justify-center rounded-xl"
			>
				<ActivityIcon />
			</div>
			<div>
				<Card.Title class="text-base">How are you arriving?</Card.Title>
				<Card.Description>Optional signals for better training context.</Card.Description>
			</div>
		</div>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		<Field.FieldGroup class="grid grid-cols-3 gap-3">
			<Field.Field>
				<Field.FieldLabel for="readiness-energy">Energy</Field.FieldLabel>
				<NativeSelect.Root id="readiness-energy" bind:value={energy}>
					<NativeSelect.Option value="">—</NativeSelect.Option>
					{#each [1, 2, 3, 4, 5] as value}<NativeSelect.Option value={value.toString()}
							>{value} / 5</NativeSelect.Option
						>{/each}
				</NativeSelect.Root>
			</Field.Field>
			<Field.Field>
				<Field.FieldLabel for="readiness-soreness">Soreness</Field.FieldLabel>
				<NativeSelect.Root id="readiness-soreness" bind:value={soreness}>
					<NativeSelect.Option value="">—</NativeSelect.Option>
					{#each [1, 2, 3, 4, 5] as value}<NativeSelect.Option value={value.toString()}
							>{value} / 5</NativeSelect.Option
						>{/each}
				</NativeSelect.Root>
			</Field.Field>
			<Field.Field>
				<Field.FieldLabel for="readiness-motivation">Drive</Field.FieldLabel>
				<NativeSelect.Root id="readiness-motivation" bind:value={motivation}>
					<NativeSelect.Option value="">—</NativeSelect.Option>
					{#each [1, 2, 3, 4, 5] as value}<NativeSelect.Option value={value.toString()}
							>{value} / 5</NativeSelect.Option
						>{/each}
				</NativeSelect.Root>
			</Field.Field>
		</Field.FieldGroup>
		<Field.FieldGroup class="grid grid-cols-[7rem_1fr] gap-3">
			<Field.Field>
				<Field.FieldLabel for="readiness-sleep">Sleep hours</Field.FieldLabel>
				<Input id="readiness-sleep" type="number" min="0" max="24" step="0.25" bind:value={sleep} />
			</Field.Field>
			<Field.Field>
				<Field.FieldLabel for="readiness-note">Session note</Field.FieldLabel>
				<Input
					id="readiness-note"
					maxlength={2000}
					placeholder="Focus, discomfort, context…"
					bind:value={notes}
				/>
			</Field.Field>
		</Field.FieldGroup>
		<div class="flex items-center justify-between gap-3">
			<p class="text-muted-foreground text-xs">{message}</p>
			<Button variant="outline" size="sm" disabled={saving} onclick={save}>
				{#if saving}<Spinner data-icon="inline-start" />{:else}<SaveIcon
						data-icon="inline-start"
					/>{/if}
				Save
			</Button>
		</div>
	</Card.Content>
</Card.Root>
