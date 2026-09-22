<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import ActivityIcon from '@lucide/svelte/icons/activity';
	import CameraIcon from '@lucide/svelte/icons/camera';
	import FlagIcon from '@lucide/svelte/icons/flag';
	import RulerIcon from '@lucide/svelte/icons/ruler';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { LineChart } from 'layerchart';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Chart from '$lib/components/ui/chart';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { Spinner } from '$lib/components/ui/spinner';
	import {
		addProgressPhoto,
		finishPhase,
		getBodyPhasesData,
		getBodyOverviewData,
		getMeasurementHistoryData,
		getProgressPhotosData,
		getWeightHistoryData,
		logMeasurement,
		logWeight,
		removeProgressPhoto,
		startPhase
	} from '$lib/features/body/body.remote';

	const overview = $derived(await getBodyOverviewData());
	const history = $derived(await getWeightHistoryData());
	const measurements = $derived(await getMeasurementHistoryData());
	const phases = $derived(await getBodyPhasesData());
	const photos = $derived(await getProgressPhotosData());
	const activePhase = $derived(phases.find((phase) => phase.endsAt === null) ?? null);
	const chartConfig = {
		weightKg: { label: 'Weight (kg)', color: 'var(--chart-1)' }
	} satisfies Chart.ChartConfig;
	const weightPoints = $derived(
		history
			.slice(0, 30)
			.reverse()
			.map((entry) => ({
				label: new Date(entry.measuredAt).toLocaleDateString(undefined, {
					month: 'short',
					day: 'numeric'
				}),
				weightKg: entry.weightG / 1000
			}))
	);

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
	let phaseType = $state<'cut' | 'bulk' | 'recomp' | 'maintenance'>('maintenance');
	let phaseTargetKg = $state('');
	let phaseNotes = $state('');
	let phaseSaving = $state(false);
	let phaseMessage = $state('');
	let photoType = $state<'front' | 'side' | 'back' | 'other'>('front');
	let photoDataUrl = $state('');
	let photoWeightKg = $state('');
	let photoNotes = $state('');
	let photoSaving = $state(false);
	let photoMessage = $state('');
	let photoInput = $state<HTMLInputElement>();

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

	async function savePhase() {
		const target = phaseTargetKg === '' ? null : Number(phaseTargetKg.replace(',', '.'));
		if (target !== null && (!Number.isFinite(target) || target <= 0 || target > 500)) {
			phaseMessage = 'Enter a valid target weight or leave it blank.';
			return;
		}
		phaseSaving = true;
		phaseMessage = '';
		try {
			await startPhase({
				phase: phaseType,
				targetWeightG: target === null ? null : Math.round(target * 1000),
				notes: phaseNotes.trim() || null
			});
			phaseTargetKg = '';
			phaseNotes = '';
			phaseMessage = 'New body phase started.';
			await invalidateAll();
		} catch (error) {
			phaseMessage = error instanceof Error ? error.message : 'Could not start the phase.';
		} finally {
			phaseSaving = false;
		}
	}

	async function endPhase() {
		if (!activePhase) return;
		phaseSaving = true;
		try {
			await finishPhase(activePhase.id);
			phaseMessage = 'Body phase completed.';
			await invalidateAll();
		} finally {
			phaseSaving = false;
		}
	}

	async function selectPhoto(event: Event) {
		photoMessage = '';
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (!file) {
			photoDataUrl = '';
			return;
		}
		if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
			photoMessage = 'Choose a JPEG, PNG, or WebP photo.';
			photoDataUrl = '';
			return;
		}
		if (file.size > 8 * 1024 * 1024) {
			photoMessage = 'Progress photos must be smaller than 8 MB.';
			photoDataUrl = '';
			return;
		}
		photoDataUrl = await fileAsDataUrl(file);
	}

	async function savePhoto() {
		if (!photoDataUrl) return;
		const weight = photoWeightKg === '' ? null : Number(photoWeightKg.replace(',', '.'));
		if (weight !== null && (!Number.isFinite(weight) || weight <= 0 || weight > 500)) {
			photoMessage = 'Enter a valid body weight or leave it blank.';
			return;
		}
		photoSaving = true;
		photoMessage = '';
		try {
			await addProgressPhoto({
				type: photoType,
				dataUrl: photoDataUrl,
				bodyWeightG: weight === null ? null : Math.round(weight * 1000),
				notes: photoNotes.trim() || null
			});
			photoDataUrl = '';
			photoWeightKg = '';
			photoNotes = '';
			if (photoInput) photoInput.value = '';
			photoMessage = 'Progress photo saved.';
			await invalidateAll();
		} catch (error) {
			photoMessage = error instanceof Error ? error.message : 'Could not save the photo.';
		} finally {
			photoSaving = false;
		}
	}

	async function deletePhoto(id: string) {
		if (!window.confirm('Delete this progress photo? This cannot be undone.')) return;
		try {
			await removeProgressPhoto(id);
			photoMessage = 'Progress photo deleted.';
			await invalidateAll();
		} catch (error) {
			photoMessage = error instanceof Error ? error.message : 'Could not delete the photo.';
		}
	}

	function fileAsDataUrl(file: File) {
		return new Promise<string>((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result));
			reader.onerror = () => reject(new Error('Could not read the selected photo.'));
			reader.readAsDataURL(file);
		});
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

		{#if weightPoints.length > 1}
			<Card.Root>
				<Card.Header>
					<Card.Title>Weight trend</Card.Title>
					<Card.Description>Your latest {weightPoints.length} weigh-ins</Card.Description>
				</Card.Header>
				<Card.Content>
					<Chart.Container config={chartConfig} class="min-h-56 w-full">
						<LineChart
							data={weightPoints}
							x="label"
							y="weightKg"
							axis="x"
							series={[
								{
									key: 'weightKg',
									label: chartConfig.weightKg.label,
									color: chartConfig.weightKg.color
								}
							]}
							props={{ xAxis: { format: (value) => String(value).split(' ')[0] } }}
						>
							{#snippet tooltip()}<Chart.Tooltip />{/snippet}
						</LineChart>
					</Chart.Container>
				</Card.Content>
			</Card.Root>
		{/if}

		<Card.Root class="overflow-hidden">
			<Card.Header>
				<div class="flex items-center gap-2">
					<CameraIcon /><Card.Title>Progress photos</Card.Title>
				</div>
				<Card.Description
					>Use the same light, distance, and pose for honest comparisons.</Card.Description
				>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				{#if photos.length > 0}
					<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
						{#each photos.slice(0, 12) as photo}
							<figure class="group bg-muted relative overflow-hidden rounded-xl border">
								<img
									class="aspect-[3/4] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
									src={`/progress-photos/${photo.id}`}
									alt={`${photo.type} progress view from ${new Date(photo.capturedAt).toLocaleDateString()}`}
									loading="lazy"
								/>
								<figcaption
									class="from-background/95 absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t to-transparent p-2 pt-8"
								>
									<div class="min-w-0">
										<p class="truncate text-xs font-semibold capitalize">{photo.type}</p>
										<p class="text-muted-foreground text-[0.65rem]">
											{new Date(photo.capturedAt).toLocaleDateString()}{photo.bodyWeightG
												? ` · ${(photo.bodyWeightG / 1000).toFixed(1)} kg`
												: ''}
										</p>
									</div>
									<Button
										class="size-8 shrink-0"
										variant="ghost"
										size="icon"
										aria-label="Delete progress photo"
										onclick={() => deletePhoto(photo.id)}><TrashIcon /></Button
									>
								</figcaption>
							</figure>
						{/each}
					</div>
				{/if}

				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="progress-photo">New photo</Field.FieldLabel>
						<Input
							bind:ref={photoInput}
							id="progress-photo"
							type="file"
							accept="image/jpeg,image/png,image/webp"
							capture="environment"
							onchange={selectPhoto}
						/>
					</Field.Field>
					{#if photoDataUrl}
						<img
							class="bg-muted aspect-video w-full rounded-xl border object-cover"
							src={photoDataUrl}
							alt="Selected progress preview"
						/>
					{/if}
					<Field.FieldGroup class="grid grid-cols-2 gap-3">
						<Field.Field>
							<Field.FieldLabel for="photo-type">View</Field.FieldLabel>
							<NativeSelect.Root id="photo-type" bind:value={photoType}>
								<NativeSelect.Option value="front">Front</NativeSelect.Option>
								<NativeSelect.Option value="side">Side</NativeSelect.Option>
								<NativeSelect.Option value="back">Back</NativeSelect.Option>
								<NativeSelect.Option value="other">Other</NativeSelect.Option>
							</NativeSelect.Root>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="photo-weight">Body weight (kg)</Field.FieldLabel>
							<Input
								id="photo-weight"
								bind:value={photoWeightKg}
								min="1"
								max="500"
								type="number"
								placeholder={overview.latest
									? (overview.latest.weightG / 1000).toFixed(1)
									: 'Optional'}
							/>
						</Field.Field>
					</Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="photo-notes">Notes</Field.FieldLabel>
						<Input
							id="photo-notes"
							bind:value={photoNotes}
							maxlength={500}
							placeholder="Lighting, pose, or phase context…"
						/>
					</Field.Field>
					<Button class="w-full" disabled={photoSaving || !photoDataUrl} onclick={savePhoto}>
						{#if photoSaving}<Spinner data-icon="inline-start" />{:else}<CameraIcon
								data-icon="inline-start"
							/>{/if}Save progress photo
					</Button>
				</Field.FieldGroup>
				{#if photoMessage}<p class="text-muted-foreground text-sm">{photoMessage}</p>{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<div class="flex items-center justify-between gap-3">
					<div class="flex items-center gap-2">
						<FlagIcon /><Card.Title>Body phase</Card.Title>
					</div>
					{#if activePhase}<Badge class="capitalize">{activePhase.phase}</Badge>{/if}
				</div>
				<Card.Description>Give each weight trend a clear intention.</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				{#if activePhase}
					<div class="bg-muted/50 flex flex-col gap-1 rounded-xl p-3">
						<p class="font-medium capitalize">{activePhase.phase} in progress</p>
						<p class="text-muted-foreground text-sm">
							Started {new Date(activePhase.startsAt).toLocaleDateString()}{activePhase.startWeightG
								? ` at ${(activePhase.startWeightG / 1000).toFixed(1)} kg`
								: ''}{activePhase.targetWeightG
								? ` · target ${(activePhase.targetWeightG / 1000).toFixed(1)} kg`
								: ''}
						</p>
						{#if activePhase.notes}<p class="text-muted-foreground text-sm">
								{activePhase.notes}
							</p>{/if}
					</div>
				{/if}
				<Field.FieldGroup class="grid grid-cols-2 gap-3">
					<Field.Field>
						<Field.FieldLabel for="phase-type">New phase</Field.FieldLabel>
						<NativeSelect.Root id="phase-type" bind:value={phaseType}>
							<NativeSelect.Option value="cut">Cut</NativeSelect.Option>
							<NativeSelect.Option value="bulk">Bulk</NativeSelect.Option>
							<NativeSelect.Option value="recomp">Recomp</NativeSelect.Option>
							<NativeSelect.Option value="maintenance">Maintenance</NativeSelect.Option>
						</NativeSelect.Root>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="phase-target">Target kg</Field.FieldLabel>
						<Input id="phase-target" bind:value={phaseTargetKg} min="1" max="500" type="number" />
					</Field.Field>
				</Field.FieldGroup>
				<Field.Field>
					<Field.FieldLabel for="phase-notes">Notes</Field.FieldLabel>
					<Input
						id="phase-notes"
						bind:value={phaseNotes}
						maxlength={1000}
						placeholder="Rate, duration, nutrition context…"
					/>
				</Field.Field>
				<div class="grid grid-cols-2 gap-2">
					{#if activePhase}
						<Button variant="outline" disabled={phaseSaving} onclick={endPhase}>End current</Button>
					{:else}<div></div>{/if}
					<Button disabled={phaseSaving} onclick={savePhase}>
						{#if phaseSaving}<Spinner data-icon="inline-start" />{/if}Start phase
					</Button>
				</div>
				{#if phaseMessage}<p class="text-muted-foreground text-sm">{phaseMessage}</p>{/if}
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
