<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import CalculatorIcon from '@lucide/svelte/icons/calculator';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { Spinner } from '$lib/components/ui/spinner';
	import { calculatePlatesWithInventory } from '$lib/domain/plates';
	import {
		addBar,
		addEquipment,
		getBars,
		getEquipment,
		getPlateInventory,
		savePlate
	} from '$lib/features/library/library.remote';

	const equipment = $derived(await getEquipment());
	const bars = $derived(await getBars());
	const plates = $derived(await getPlateInventory());
	const equipmentTypes = [
		['barbell', 'Barbell'],
		['ez_bar', 'EZ bar'],
		['trap_bar', 'Trap bar'],
		['smith', 'Smith machine'],
		['dumbbell', 'Dumbbell'],
		['cable', 'Cable'],
		['machine_stack', 'Machine stack'],
		['plate_loaded_machine', 'Plate-loaded machine'],
		['bodyweight', 'Bodyweight'],
		['other', 'Other']
	] as const;

	type EquipmentType = (typeof equipmentTypes)[number][0];
	let equipmentName = $state('');
	let equipmentType = $state<EquipmentType>('other');
	let baseWeightKg = $state('0');
	let equipmentSaving = $state(false);
	let equipmentMessage = $state('');
	let barName = $state('');
	let barWeightKg = $state('20');
	let barEquipmentId = $state('');
	let barSaving = $state(false);
	let barMessage = $state('');
	let plateWeightKg = $state('20');
	let plateCount = $state('2');
	let plateSaving = $state(false);
	let plateMessage = $state('');
	let calculatorBarId = $state('');
	let targetWeightKg = $state('');
	const plateCalculation = $derived.by(() => {
		const bar = bars.find((item) => item.id === calculatorBarId);
		const targetG = Math.round(Number(targetWeightKg.replace(',', '.')) * 1000);
		if (!bar || !Number.isFinite(targetG) || targetG <= 0) return null;
		return calculatePlatesWithInventory(
			targetG,
			bar.weightG,
			plates.map((plate) => ({
				weightG: plate.weightG,
				availablePairs: Math.floor(plate.availableCount / 2)
			}))
		);
	});

	$effect(() => {
		if (!calculatorBarId && bars[0]) calculatorBarId = bars[0].id;
	});

	async function saveEquipment() {
		equipmentMessage = '';
		const baseWeightG = Math.round(Number(baseWeightKg.replace(',', '.')) * 1000);
		if (!equipmentName.trim() || !Number.isFinite(baseWeightG) || baseWeightG < 0) {
			equipmentMessage = 'Enter a name and a valid base weight.';
			return;
		}
		equipmentSaving = true;
		try {
			await addEquipment({ name: equipmentName, type: equipmentType, baseWeightG });
			equipmentName = '';
			equipmentMessage = 'Equipment added.';
			await invalidateAll();
		} catch (error) {
			equipmentMessage = error instanceof Error ? error.message : 'Could not add equipment.';
		} finally {
			equipmentSaving = false;
		}
	}

	async function saveBar() {
		barMessage = '';
		const weightG = Math.round(Number(barWeightKg.replace(',', '.')) * 1000);
		if (!barName.trim() || !Number.isFinite(weightG) || weightG <= 0) {
			barMessage = 'Enter a bar name and a positive weight.';
			return;
		}
		barSaving = true;
		try {
			await addBar({ name: barName, weightG, equipmentId: barEquipmentId || undefined });
			barName = '';
			barMessage = 'Bar added.';
			await invalidateAll();
		} catch (error) {
			barMessage = error instanceof Error ? error.message : 'Could not add bar.';
		} finally {
			barSaving = false;
		}
	}

	async function savePlateEntry() {
		plateMessage = '';
		const weightG = Math.round(Number(plateWeightKg.replace(',', '.')) * 1000);
		const availableCount = Number(plateCount);
		if (
			!Number.isFinite(weightG) ||
			weightG <= 0 ||
			!Number.isInteger(availableCount) ||
			availableCount < 0
		) {
			plateMessage = 'Enter a plate weight and the number of individual plates available.';
			return;
		}
		plateSaving = true;
		try {
			await savePlate({ weightG, availableCount });
			plateMessage = 'Plate inventory updated.';
			await invalidateAll();
		} catch (error) {
			plateMessage = error instanceof Error ? error.message : 'Could not update plate inventory.';
		} finally {
			plateSaving = false;
		}
	}
</script>

<svelte:boundary>
	<div class="flex flex-col gap-4 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">GYM SETUP</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Equipment</h1>
			<p class="text-muted-foreground text-sm">
				Record the equipment and bars available at your gym.
			</p>
		</header>

		<Card.Root>
			<Card.Header><Card.Title>Add equipment</Card.Title></Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="equipment-name">Name</Field.FieldLabel>
						<Input
							id="equipment-name"
							bind:value={equipmentName}
							placeholder="e.g. Hammer Strength incline press"
						/>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="equipment-type">Type</Field.FieldLabel>
						<NativeSelect.Root id="equipment-type" bind:value={equipmentType} class="w-full">
							{#each equipmentTypes as [value, label]}
								<NativeSelect.Option {value}>{label}</NativeSelect.Option>
							{/each}
						</NativeSelect.Root>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="equipment-base-weight">Base weight (kg)</Field.FieldLabel>
						<Input
							id="equipment-base-weight"
							bind:value={baseWeightKg}
							inputmode="decimal"
							min="0"
							type="number"
						/>
					</Field.Field>
					<Field.Field>
						<Button class="w-full" disabled={equipmentSaving} onclick={saveEquipment}>
							{#if equipmentSaving}<Spinner data-icon="inline-start" />{/if}
							{equipmentSaving ? 'Adding…' : 'Add equipment'}
						</Button>
					</Field.Field>
				</Field.FieldGroup>
				{#if equipmentMessage}<p class="text-muted-foreground mt-3 text-sm">
						{equipmentMessage}
					</p>{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title>Plate inventory</Card.Title>
				<Card.Description
					>Counts are individual plates; Ascend calculates matching pairs.</Card.Description
				>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<div class="grid grid-cols-2 gap-3">
						<Field.Field>
							<Field.FieldLabel for="plate-weight">Plate kg</Field.FieldLabel>
							<Input
								id="plate-weight"
								bind:value={plateWeightKg}
								inputmode="decimal"
								min="0.25"
								type="number"
							/>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="plate-count">Available count</Field.FieldLabel>
							<Input
								id="plate-count"
								bind:value={plateCount}
								inputmode="numeric"
								min="0"
								type="number"
							/>
						</Field.Field>
					</div>
					<Field.Field>
						<Button class="w-full" disabled={plateSaving} onclick={savePlateEntry}>
							{#if plateSaving}<Spinner data-icon="inline-start" />{/if}{plateSaving
								? 'Saving…'
								: 'Save plate inventory'}
						</Button>
					</Field.Field>
				</Field.FieldGroup>
				{#if plateMessage}<p class="text-muted-foreground mt-3 text-sm">{plateMessage}</p>{/if}
			</Card.Content>
			<Card.Footer class="flex flex-wrap gap-2">
				{#each plates as plate}<Badge variant="secondary"
						>{(plate.weightG / 1000).toFixed(2)} kg × {plate.availableCount}</Badge
					>{:else}<span class="text-muted-foreground text-sm">No plates recorded yet.</span>{/each}
			</Card.Footer>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<div class="flex items-center gap-2">
					<CalculatorIcon /><Card.Title>Plate calculator</Card.Title>
				</div>
				<Card.Description>Enter the total weight you want on the bar.</Card.Description>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="calculator-bar">Bar</Field.FieldLabel>
						<NativeSelect.Root id="calculator-bar" bind:value={calculatorBarId}>
							<NativeSelect.Option value="">Choose a bar</NativeSelect.Option>
							{#each bars as bar}<NativeSelect.Option value={bar.id}
									>{bar.name} · {(bar.weightG / 1000).toFixed(1)} kg</NativeSelect.Option
								>{/each}
						</NativeSelect.Root>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="target-weight">Target total kg</Field.FieldLabel>
						<Input
							id="target-weight"
							bind:value={targetWeightKg}
							inputmode="decimal"
							min="0"
							type="number"
							placeholder="100"
						/>
					</Field.Field>
				</Field.FieldGroup>
				{#if plateCalculation}
					<div class="bg-muted/50 mt-4 flex flex-col gap-2 rounded-md p-4">
						{#if plateCalculation.achievable}
							<p class="font-medium">Load each side with</p>
							<div class="flex flex-wrap gap-2">
								{#each plateCalculation.perSide as plate}<Badge
										>{(plate / 1000).toFixed(2)} kg</Badge
									>{:else}<Badge>Bar only</Badge>{/each}
							</div>
						{:else}
							<p class="text-destructive text-sm">
								That exact total is not possible with the current inventory.
							</p>
						{/if}
					</div>
				{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header><Card.Title>Add bar</Card.Title></Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="bar-name">Name</Field.FieldLabel>
						<Input id="bar-name" bind:value={barName} placeholder="e.g. Competition bar" />
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="bar-weight">Weight (kg)</Field.FieldLabel>
						<Input
							id="bar-weight"
							bind:value={barWeightKg}
							inputmode="decimal"
							min="0"
							type="number"
						/>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="bar-equipment"
							>Attached equipment <span class="text-muted-foreground">optional</span
							></Field.FieldLabel
						>
						<NativeSelect.Root id="bar-equipment" bind:value={barEquipmentId} class="w-full">
							<NativeSelect.Option value="">None</NativeSelect.Option>
							{#each equipment as item}
								<NativeSelect.Option value={item.id}>{item.name}</NativeSelect.Option>
							{/each}
						</NativeSelect.Root>
					</Field.Field>
					<Field.Field>
						<Button class="w-full" disabled={barSaving} onclick={saveBar}>
							{#if barSaving}<Spinner data-icon="inline-start" />{/if}
							{barSaving ? 'Adding…' : 'Add bar'}
						</Button>
					</Field.Field>
				</Field.FieldGroup>
				{#if barMessage}<p class="text-muted-foreground mt-3 text-sm">{barMessage}</p>{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header><Card.Title>Available equipment</Card.Title></Card.Header>
			<Card.Content class="p-0">
				<ul class="divide-border divide-y">
					{#each equipment as item}
						<li class="flex justify-between gap-4 px-6 py-4 text-sm">
							<span class="font-medium">{item.name}</span>
							<span class="text-muted-foreground">{(item.baseWeightG / 1000).toFixed(1)} kg</span>
						</li>
					{:else}
						<li class="text-muted-foreground px-6 py-5 text-sm">No equipment added yet.</li>
					{/each}
				</ul>
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header><Card.Title>Bars</Card.Title></Card.Header>
			<Card.Content class="p-0">
				<ul class="divide-border divide-y">
					{#each bars as bar}
						<li class="flex justify-between gap-4 px-6 py-4 text-sm">
							<span class="font-medium">{bar.name}</span>
							<span class="text-muted-foreground">{(bar.weightG / 1000).toFixed(1)} kg</span>
						</li>
					{:else}
						<li class="text-muted-foreground px-6 py-5 text-sm">No bars added yet.</li>
					{/each}
				</ul>
			</Card.Content>
		</Card.Root>
	</div>

	{#snippet pending()}
		<div class="text-muted-foreground p-4 text-sm">Loading equipment…</div>
	{/snippet}
</svelte:boundary>
