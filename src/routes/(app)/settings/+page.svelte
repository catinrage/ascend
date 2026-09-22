<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import SaveIcon from '@lucide/svelte/icons/save';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { Spinner } from '$lib/components/ui/spinner';
	import { getSettings, saveWorkoutSettings } from '$lib/features/settings/settings.remote';
	import {
		getBackup,
		getCsvExport,
		getDbInfo,
		restoreBackup
	} from '$lib/features/backup/backup.remote';

	const settings = $derived(await getSettings());
	const dbInfo = $derived(await getDbInfo());

	let backupMessage = $state('');
	let csvDataset = $state<
		'workouts' | 'sets' | 'body-weight' | 'measurements' | 'nutrition' | 'goals'
	>('workouts');
	let csvExporting = $state(false);
	let initialized = $state(false);
	let autoRest = $state('on');
	let timerSound = $state('on');
	let timerVibration = $state('on');
	let wakeLock = $state('on');
	let defaultRestSeconds = $state('90');
	let workoutSaving = $state(false);
	let workoutMessage = $state('');

	$effect(() => {
		if (initialized) return;
		initialized = true;
		autoRest = settings.autoStartRestTimer === 1 ? 'on' : 'off';
		timerSound = settings.timerSound === 1 ? 'on' : 'off';
		timerVibration = settings.timerVibration === 1 ? 'on' : 'off';
		wakeLock = settings.wakeLockDuringWorkout === 1 ? 'on' : 'off';
		defaultRestSeconds = settings.defaultRestSeconds.toString();
	});

	async function saveWorkoutPreferences() {
		const rest = Number(defaultRestSeconds);
		if (!Number.isInteger(rest) || rest < 0 || rest > 3600) {
			workoutMessage = 'Default rest must be between 0 and 3600 seconds.';
			return;
		}
		workoutSaving = true;
		workoutMessage = '';
		try {
			await saveWorkoutSettings({
				autoStartRestTimer: autoRest === 'on',
				timerSound: timerSound === 'on',
				timerVibration: timerVibration === 'on',
				wakeLockDuringWorkout: wakeLock === 'on',
				defaultRestSeconds: rest
			});
			workoutMessage = 'Workout preferences saved.';
			await invalidateAll();
		} catch (error) {
			workoutMessage = error instanceof Error ? error.message : 'Could not save preferences.';
		} finally {
			workoutSaving = false;
		}
	}

	async function doExport() {
		backupMessage = '';
		try {
			const backup = await getBackup();
			const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `ascend-backup-${new Date().toISOString().slice(0, 10)}.json`;
			a.click();
			URL.revokeObjectURL(url);
			backupMessage = 'Backup downloaded';
		} catch (e) {
			backupMessage = e instanceof Error ? e.message : 'Export failed';
		}
	}

	async function doImport(e: Event) {
		backupMessage = '';
		const input = e.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		try {
			const text = await file.text();
			const json = JSON.parse(text);
			await restoreBackup(json);
			backupMessage = 'Backup restored';
		} catch (err) {
			backupMessage = err instanceof Error ? err.message : 'Import failed';
		} finally {
			input.value = '';
		}
	}

	async function doCsvExport() {
		backupMessage = '';
		csvExporting = true;
		try {
			const exported = await getCsvExport(csvDataset);
			const blob = new Blob([exported.content], { type: 'text/csv;charset=utf-8' });
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = exported.filename;
			a.click();
			URL.revokeObjectURL(url);
			backupMessage = `${exported.rowCount} ${csvDataset} rows exported.`;
		} catch (error) {
			backupMessage = error instanceof Error ? error.message : 'CSV export failed';
		} finally {
			csvExporting = false;
		}
	}
</script>

<svelte:boundary>
	<div class="flex flex-col gap-4 p-4">
		<h1 class="text-xl font-bold">Settings</h1>

		<Card.Root>
			<Card.Header><Card.Title>Profile / Units</Card.Title></Card.Header>
			<Card.Content class="flex flex-col gap-1">
				<p class="text-sm">Weight unit: {settings.weightUnit}</p>
				<p class="text-muted-foreground text-sm">
					Theme: {settings.theme} · Rest: {settings.defaultRestSeconds}s
				</p>
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title>Workout experience</Card.Title>
				<Card.Description>Control rest automation and device feedback.</Card.Description>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.FieldGroup class="grid grid-cols-2 gap-3">
						<Field.Field>
							<Field.FieldLabel for="auto-rest">Auto-start rest</Field.FieldLabel>
							<NativeSelect.Root id="auto-rest" bind:value={autoRest}>
								<NativeSelect.Option value="on">On</NativeSelect.Option>
								<NativeSelect.Option value="off">Off</NativeSelect.Option>
							</NativeSelect.Root>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="default-rest">Default rest</Field.FieldLabel>
							<Input
								id="default-rest"
								bind:value={defaultRestSeconds}
								min="0"
								max="3600"
								type="number"
							/>
						</Field.Field>
					</Field.FieldGroup>
					<Field.FieldGroup class="grid grid-cols-3 gap-3">
						<Field.Field>
							<Field.FieldLabel for="timer-sound">Sound</Field.FieldLabel>
							<NativeSelect.Root id="timer-sound" bind:value={timerSound}>
								<NativeSelect.Option value="on">On</NativeSelect.Option>
								<NativeSelect.Option value="off">Off</NativeSelect.Option>
							</NativeSelect.Root>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="timer-vibration">Vibrate</Field.FieldLabel>
							<NativeSelect.Root id="timer-vibration" bind:value={timerVibration}>
								<NativeSelect.Option value="on">On</NativeSelect.Option>
								<NativeSelect.Option value="off">Off</NativeSelect.Option>
							</NativeSelect.Root>
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="wake-lock">Wake lock</Field.FieldLabel>
							<NativeSelect.Root id="wake-lock" bind:value={wakeLock}>
								<NativeSelect.Option value="on">On</NativeSelect.Option>
								<NativeSelect.Option value="off">Off</NativeSelect.Option>
							</NativeSelect.Root>
						</Field.Field>
					</Field.FieldGroup>
					<Button class="w-full" disabled={workoutSaving} onclick={saveWorkoutPreferences}>
						{#if workoutSaving}<Spinner data-icon="inline-start" />{:else}<SaveIcon
								data-icon="inline-start"
							/>{/if}Save workout settings
					</Button>
					{#if workoutMessage}<p class="text-muted-foreground text-sm">{workoutMessage}</p>{/if}
				</Field.FieldGroup>
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title>Data</Card.Title>
				<Card.Description>Keep a portable copy or analyze your history elsewhere.</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-3">
				<Button class="w-full" variant="secondary" onclick={doExport}>Export Ascend Backup</Button>
				<Field.FieldGroup class="grid grid-cols-[1fr_auto] gap-2">
					<Field.Field>
						<Field.FieldLabel for="csv-dataset">CSV dataset</Field.FieldLabel>
						<NativeSelect.Root id="csv-dataset" bind:value={csvDataset}>
							<NativeSelect.Option value="workouts">Workout sessions</NativeSelect.Option>
							<NativeSelect.Option value="sets">Workout sets</NativeSelect.Option>
							<NativeSelect.Option value="body-weight">Body weight</NativeSelect.Option>
							<NativeSelect.Option value="measurements">Measurements</NativeSelect.Option>
							<NativeSelect.Option value="nutrition">Nutrition</NativeSelect.Option>
							<NativeSelect.Option value="goals">Goals</NativeSelect.Option>
						</NativeSelect.Root>
					</Field.Field>
					<Button class="self-end" variant="outline" disabled={csvExporting} onclick={doCsvExport}>
						{#if csvExporting}<Spinner data-icon="inline-start" />{:else}<DownloadIcon
								data-icon="inline-start"
							/>{/if}Export CSV
					</Button>
				</Field.FieldGroup>
				<Field.Field>
					<Field.FieldLabel for="restore-backup">Import Ascend Backup</Field.FieldLabel>
					<Input id="restore-backup" type="file" accept="application/json" onchange={doImport} />
				</Field.Field>
				{#if backupMessage}<p class="text-muted-foreground text-sm">{backupMessage}</p>{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header><Card.Title>Diagnostics</Card.Title></Card.Header>
			<Card.Content
				><pre class="text-muted-foreground overflow-auto text-xs">{JSON.stringify(
						dbInfo,
						null,
						2
					)}</pre></Card.Content
			>
		</Card.Root>
	</div>

	{#snippet pending()}
		<div class="text-muted-foreground p-4 text-sm">Loading settings…</div>
	{/snippet}
</svelte:boundary>
