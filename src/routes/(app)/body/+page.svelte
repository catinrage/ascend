<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import ActivityIcon from '@lucide/svelte/icons/activity';
	import RulerIcon from '@lucide/svelte/icons/ruler';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { Spinner } from '$lib/components/ui/spinner';
	import {
		getBodyOverviewData,
		getMeasurementHistoryData,
		getWeightHistoryData,
		logMeasurement,
		logWeight
	} from '$lib/features/body/body.remote';

	const overview = $derived(await getBodyOverviewData());
	const history = $derived(await getWeightHistoryData());
	const measurements = $derived(await getMeasurementHistoryData());

	let weightKg = $state('');
	let saving = $state(false);
	let message = $state('');
	let measurementType = $state<
		'waist' | 'chest' | 'hips' | 'neck' | 'arm' | 'thigh' | 'calf' | 'custom'
	>('waist');
	let measurementCm = $state('');
	let customMeasurementName = $state('');
	let measurementSaving = $state(false);
	let measurementMessage = $state('');

	async function save() {
		message = '';
		const n = Number(weightKg.replace(',', '.'));
		if (!Number.isFinite(n) || n <= 0 || n > 500) {
			message = 'Enter a valid weight in kg';
			return;
		}
		saving = true;
		try {
			await logWeight({ weightG: Math.round(n * 1000) });
			weightKg = '';
			message = 'Saved';
			await invalidateAll();
		} catch (e) {
			message = e instanceof Error ? e.message : 'Save failed';
		} finally {
			saving = false;
		}
	}

	async function saveMeasurement() {
		measurementMessage = '';
		const value = Number(measurementCm.replace(',', '.'));
		if (!Number.isFinite(value) || value <= 0 || value > 300) {
			measurementMessage = 'Enter a valid measurement in cm.';
			return;
		}
		if (measurementType === 'custom' && !customMeasurementName.trim()) {
			measurementMessage = 'Name the custom measurement.';
			return;
		}
		measurementSaving = true;
		try {
			await logMeasurement({
				type: measurementType,
				customName: measurementType === 'custom' ? customMeasurementName : null,
				valueMm: Math.round(value * 10),
				notes: null
			});
			measurementCm = '';
			customMeasurementName = '';
			measurementMessage = 'Measurement saved.';
			await invalidateAll();
		} catch (error) {
			measurementMessage = error instanceof Error ? error.message : 'Could not save measurement.';
		} finally {
			measurementSaving = false;
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">BODY</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Body trends</h1>
			<p class="text-muted-foreground text-sm">Track the slow changes that training creates.</p>
		</header>

		<Card.Root>
			<Card.Header
				><div class="flex items-center gap-2">
					<ActivityIcon /><Card.Title>Weight</Card.Title>
				</div></Card.Header
			>
			<Card.Content class="flex flex-col gap-4">
				{#if overview.latest}
					<p class="text-3xl font-bold tabular-nums">
						{(overview.latest.weightG / 1000).toFixed(1)} kg
					</p>
					{#if overview.avg7}
						<p class="text-muted-foreground text-sm">
							7-day avg {(overview.avg7 / 1000).toFixed(1)} kg
						</p>
					{/if}
				{:else}
					<p class="text-muted-foreground text-sm">No weigh-ins yet.</p>
				{/if}
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="weight">New weigh-in (kg)</Field.FieldLabel>
						<Input
							id="weight"
							bind:value={weightKg}
							inputmode="decimal"
							placeholder="82.4"
							type="number"
						/>
					</Field.Field>
				</Field.FieldGroup>
				<Button class="w-full" disabled={saving || !weightKg} onclick={save}>
					{#if saving}<Spinner data-icon="inline-start" />{/if}
					{saving ? 'Saving…' : 'Log bodyweight'}
				</Button>
				{#if message}<p class="text-muted-foreground text-sm">{message}</p>{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<div class="flex items-center gap-2">
					<RulerIcon /><Card.Title>Measurements</Card.Title>
				</div>
				<Card.Description>Use the same measuring position each time.</Card.Description>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="measurement-type">Area</Field.FieldLabel>
						<NativeSelect.Root id="measurement-type" bind:value={measurementType}>
							<NativeSelect.Option value="waist">Waist</NativeSelect.Option>
							<NativeSelect.Option value="chest">Chest</NativeSelect.Option>
							<NativeSelect.Option value="hips">Hips</NativeSelect.Option>
							<NativeSelect.Option value="neck">Neck</NativeSelect.Option>
							<NativeSelect.Option value="arm">Arm</NativeSelect.Option>
							<NativeSelect.Option value="thigh">Thigh</NativeSelect.Option>
							<NativeSelect.Option value="calf">Calf</NativeSelect.Option>
							<NativeSelect.Option value="custom">Custom</NativeSelect.Option>
						</NativeSelect.Root>
					</Field.Field>
					{#if measurementType === 'custom'}
						<Field.Field>
							<Field.FieldLabel for="measurement-name">Name</Field.FieldLabel>
							<Input
								id="measurement-name"
								bind:value={customMeasurementName}
								placeholder="e.g. Shoulders"
							/>
						</Field.Field>
					{/if}
					<Field.Field>
						<Field.FieldLabel for="measurement-value">Measurement (cm)</Field.FieldLabel>
						<Input
							id="measurement-value"
							bind:value={measurementCm}
							inputmode="decimal"
							min="1"
							max="300"
							type="number"
							placeholder="82.5"
						/>
					</Field.Field>
					<Field.Field>
						<Button
							class="w-full"
							disabled={measurementSaving || !measurementCm}
							onclick={saveMeasurement}
						>
							{#if measurementSaving}<Spinner data-icon="inline-start" />{/if}{measurementSaving
								? 'Saving…'
								: 'Log measurement'}
						</Button>
					</Field.Field>
				</Field.FieldGroup>
				{#if measurementMessage}<p class="text-muted-foreground mt-3 text-sm">
						{measurementMessage}
					</p>{/if}
			</Card.Content>
			<Card.Footer class="flex-col items-stretch gap-2">
				{#each measurements.slice(0, 12) as entry}
					<div class="flex items-center justify-between gap-3 text-sm">
						<span class="capitalize">{entry.customName ?? entry.type}</span>
						<span class="text-muted-foreground tabular-nums"
							>{(entry.valueMm / 10).toFixed(1)} cm · {new Date(
								entry.measuredAt
							).toLocaleDateString()}</span
						>
					</div>
				{:else}
					<p class="text-muted-foreground text-sm">No measurements logged yet.</p>
				{/each}
			</Card.Footer>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title>History</Card.Title>
				<Card.Description>{history.length} entries</Card.Description>
			</Card.Header>
			<Card.Content>
				<ul class="flex flex-col gap-2">
					{#each history.slice(0, 20) as h}
						<li class="flex justify-between text-sm tabular-nums">
							<span>{(h.weightG / 1000).toFixed(1)} kg</span>
							<span class="text-muted-foreground"
								>{new Date(h.measuredAt).toLocaleDateString()}</span
							>
						</li>
					{:else}
						<li class="text-muted-foreground text-sm">Nothing logged yet.</li>
					{/each}
				</ul>
			</Card.Content>
		</Card.Root>
	</main>

	{#snippet pending()}
		<div class="text-muted-foreground p-4 text-sm">Loading body…</div>
	{/snippet}
</svelte:boundary>
