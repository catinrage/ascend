<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { version } from '$app/environment';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import ActivityIcon from '@lucide/svelte/icons/activity';
	import BellRingIcon from '@lucide/svelte/icons/bell-ring';
	import CheckIcon from '@lucide/svelte/icons/check';
	import ClockIcon from '@lucide/svelte/icons/clock';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import HistoryIcon from '@lucide/svelte/icons/history';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
	import SmartphoneIcon from '@lucide/svelte/icons/smartphone';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import SunIcon from '@lucide/svelte/icons/sun';
	import TableIcon from '@lucide/svelte/icons/table';
	import TimerIcon from '@lucide/svelte/icons/timer';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import UploadIcon from '@lucide/svelte/icons/upload';
	import VibrateIcon from '@lucide/svelte/icons/vibrate';
	import WeightIcon from '@lucide/svelte/icons/weight';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import AiSettingsGroup from '$lib/components/ai/AiSettingsGroup.svelte';
	import LockSettings from '$lib/components/lock/LockSettings.svelte';
	import McpServerGroup from '$lib/components/settings/McpServerGroup.svelte';
	import FilePicker from '$lib/components/FilePicker.svelte';
	import ListGroup from '$lib/components/list/ListGroup.svelte';
	import ListRow from '$lib/components/list/ListRow.svelte';
	import ReleaseNotesList from '$lib/components/ReleaseNotesList.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Progress } from '$lib/components/ui/progress';
	import { Spinner } from '$lib/components/ui/spinner';
	import { Input } from '$lib/components/ui/input';
	import { Switch } from '$lib/components/ui/switch';
	import { clearLocalAscendData, listQueuedWorkoutActions } from '$lib/client/offline/workoutQueue';
	import { disablePush, enablePush, pushEnabled, pushSupported } from '$lib/client/push';
	import { appUpdater } from '$lib/mobile/updater.svelte';
	import LockIcon from '@lucide/svelte/icons/lock';
	import { getSettings, saveWorkoutSettings } from '$lib/features/settings/settings.remote';
	import {
		backUpNow,
		eraseAllData,
		getAutomaticBackupContent,
		getAutomaticBackups,
		getBackup,
		getCsvExport,
		getDbInfo,
		restoreBackup
	} from '$lib/features/backup/backup.remote';
	import { cn } from '$lib/utils';

	const isLocalDb = typeof __ASCEND_LOCAL_DB__ !== 'undefined' && __ASCEND_LOCAL_DB__;

	type CsvDataset = 'workouts' | 'sets' | 'body-weight' | 'measurements' | 'nutrition' | 'goals';
	type PendingRestore = { fileName: string; exportedAt: string; payload: unknown };

	const restPresets = [30, 45, 60, 90, 120, 180, 300];
	const csvOptions: { value: CsvDataset; label: string }[] = [
		{ value: 'workouts', label: 'Workout sessions' },
		{ value: 'sets', label: 'Workout sets' },
		{ value: 'body-weight', label: 'Body weight' },
		{ value: 'measurements', label: 'Measurements' },
		{ value: 'nutrition', label: 'Nutrition' },
		{ value: 'goals', label: 'Goals' }
	];
	const recordTiles = [
		{ table: 'workout_sessions', label: 'Workouts' },
		{ table: 'workout_sets', label: 'Sets' },
		{ table: 'body_weight_entries', label: 'Weigh-ins' },
		{ table: 'nutrition_entries', label: 'Food logs' },
		{ table: 'exercises', label: 'Exercises' },
		{ table: 'progress_photos', label: 'Photos' }
	];

	// One await for all of the page's queries: they load in parallel and resolve together.
	const [settings, dbInfo, automaticBackups] = $derived(
		await Promise.all([getSettings(), getDbInfo(), getAutomaticBackups()])
	);
	const latestBackup = $derived(automaticBackups[0] ?? null);
	const totalRecords = $derived(
		Object.values(dbInfo.tables as Record<string, number>).reduce((sum, count) => sum + count, 0)
	);

	const buildLabel = /^\d{12,}$/.test(version)
		? new Date(Number(version)).toLocaleString(undefined, {
				dateStyle: 'medium',
				timeStyle: 'short'
			})
		: version;

	let initialized = $state(false);
	let autoRest = $state(true);
	let timerSound = $state(true);
	let timerVibration = $state(true);
	let wakeLock = $state(true);
	let defaultRestSeconds = $state(90);
	let saveState = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let saveError = $state('');

	let csvDataset = $state<CsvDataset>('workouts');
	let busyAction = $state<'backup' | 'auto' | 'csv' | 'restore' | null>(null);
	let dataMessage = $state('');
	let pendingRestore = $state<PendingRestore | null>(null);

	let eraseOpen = $state(false);
	let eraseConfirmation = $state('');
	let erasing = $state(false);
	let eraseError = $state('');

	let lockScreenAlerts = $state(false);
	let lockScreenSupported = $state(true);
	let lockScreenBusy = $state(false);
	let lockScreenMessage = $state('');

	async function toggleLockScreenAlerts(value: boolean) {
		lockScreenBusy = true;
		lockScreenMessage = '';
		try {
			if (value) {
				lockScreenAlerts = await enablePush();
				if (!lockScreenAlerts) {
					lockScreenMessage =
						'Notifications are blocked for Ascend. Allow them in your browser or phone settings.';
				}
			} else {
				await disablePush();
				lockScreenAlerts = false;
			}
		} catch (error) {
			lockScreenAlerts = await pushEnabled().catch(() => false);
			lockScreenMessage = errorMessage(error, 'Could not change lock-screen alerts.');
		} finally {
			lockScreenBusy = false;
		}
	}

	let pendingOfflineSets = $state<number | null>(null);
	let serviceWorkerStatus = $state('Checking…');

	$effect(() => {
		if (initialized) return;
		initialized = true;
		autoRest = settings.autoStartRestTimer === 1;
		timerSound = settings.timerSound === 1;
		timerVibration = settings.timerVibration === 1;
		wakeLock = settings.wakeLockDuringWorkout === 1;
		defaultRestSeconds = settings.defaultRestSeconds;
	});

	onMount(() => {
		void appUpdater.init();
		lockScreenSupported = pushSupported();
		void pushEnabled()
			.then((enabled) => (lockScreenAlerts = enabled))
			.catch(() => (lockScreenAlerts = false));
		listQueuedWorkoutActions()
			.then((actions) => (pendingOfflineSets = actions.length))
			.catch(() => (pendingOfflineSets = null));
		if (isLocalDb) serviceWorkerStatus = 'On-device SQLite · works offline';
		else if (!('serviceWorker' in navigator)) serviceWorkerStatus = 'Not supported';
		else
			navigator.serviceWorker
				.getRegistration()
				.then((registration) => {
					serviceWorkerStatus = registration?.active
						? 'Active · works offline'
						: 'Not installed yet';
				})
				.catch(() => (serviceWorkerStatus = 'Unavailable'));
	});

	async function persistWorkoutSettings() {
		saveState = 'saving';
		saveError = '';
		try {
			await saveWorkoutSettings({
				autoStartRestTimer: autoRest,
				timerSound,
				timerVibration,
				wakeLockDuringWorkout: wakeLock,
				defaultRestSeconds
			});
			saveState = 'saved';
			await invalidateAll();
		} catch (error) {
			saveState = 'error';
			saveError = errorMessage(error, 'Could not save this change.');
		}
	}

	function toggle(setter: (checked: boolean) => void) {
		return (checked: boolean) => {
			setter(checked);
			void persistWorkoutSettings();
		};
	}

	function chooseRest(seconds: number) {
		if (seconds === defaultRestSeconds) return;
		defaultRestSeconds = seconds;
		void persistWorkoutSettings();
	}

	function formatRest(seconds: number) {
		if (seconds < 60) return `${seconds}s`;
		const minutes = seconds / 60;
		return Number.isInteger(minutes) ? `${minutes} min` : `${Math.floor(minutes)}:${seconds % 60}`;
	}

	async function download(content: string, type: string, filename: string) {
		if (isLocalDb) {
			const { exportOrShareFile } = await import('$lib/mobile/storage');
			await exportOrShareFile({ filename, mimeType: type, content });
			return;
		}
		const url = URL.createObjectURL(new Blob([content], { type }));
		const anchor = document.createElement('a');
		anchor.href = url;
		anchor.download = filename;
		anchor.click();
		URL.revokeObjectURL(url);
	}

	async function exportAutomaticBackup(name: string) {
		busyAction = 'auto';
		dataMessage = '';
		try {
			const content = await getAutomaticBackupContent(name);
			if (!content) throw new Error('Backup file is missing.');
			await download(content, 'application/json', name);
			dataMessage = isLocalDb ? 'Backup ready to share or save.' : 'Backup downloaded.';
		} catch (error) {
			dataMessage = errorMessage(error, 'Could not open that backup.');
		} finally {
			busyAction = null;
		}
	}

	async function exportBackup() {
		busyAction = 'backup';
		dataMessage = '';
		try {
			const backup = await getBackup();
			await download(
				JSON.stringify(backup, null, 2),
				'application/json',
				`ascend-backup-${new Date().toISOString().slice(0, 10)}.json`
			);
			dataMessage = isLocalDb
				? 'Backup ready to share or save. Keep it somewhere safe.'
				: 'Backup downloaded. Keep it somewhere safe.';
		} catch (error) {
			dataMessage = errorMessage(error, 'Backup export failed.');
		} finally {
			busyAction = null;
		}
	}

	async function exportCsv() {
		busyAction = 'csv';
		dataMessage = '';
		try {
			const exported = await getCsvExport(csvDataset);
			await download(exported.content, 'text/csv;charset=utf-8', exported.filename);
			dataMessage = `${exported.rowCount} rows exported to ${exported.filename}.`;
		} catch (error) {
			dataMessage = errorMessage(error, 'CSV export failed.');
		} finally {
			busyAction = null;
		}
	}

	async function chooseRestoreFile(event: Event) {
		dataMessage = '';
		pendingRestore = null;
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		try {
			const payload = JSON.parse(await file.text()) as { format?: string; exportedAt?: string };
			if (payload.format !== 'ascend') throw new Error('This file is not an Ascend backup.');
			pendingRestore = { fileName: file.name, exportedAt: payload.exportedAt ?? '', payload };
		} catch (error) {
			dataMessage =
				error instanceof SyntaxError
					? 'That file is not valid JSON.'
					: errorMessage(error, 'Could not read that file.');
		} finally {
			input.value = '';
		}
	}

	async function confirmRestore() {
		if (!pendingRestore) return;
		busyAction = 'restore';
		dataMessage = '';
		try {
			await restoreBackup(pendingRestore.payload as Parameters<typeof restoreBackup>[0]);
			pendingRestore = null;
			dataMessage = 'Backup restored.';
			await invalidateAll();
		} catch (error) {
			dataMessage = errorMessage(error, 'Restore failed.');
		} finally {
			busyAction = null;
		}
	}

	function closeErase() {
		eraseOpen = false;
		eraseConfirmation = '';
		eraseError = '';
	}

	async function eraseEverything() {
		if (eraseConfirmation.trim() !== 'DELETE') return;
		erasing = true;
		eraseError = '';
		try {
			await eraseAllData({ confirmation: 'DELETE' });
			await clearLocalAscendData();
			// A full reload drops every cached query so the app starts exactly like a new install.
			location.assign('/');
		} catch (error) {
			eraseError = errorMessage(error, 'Could not erase data. Nothing was changed.');
			erasing = false;
		}
	}

	async function makeBackupNow() {
		busyAction = 'auto';
		dataMessage = '';
		try {
			await backUpNow({});
			await invalidateAll();
			dataMessage = isLocalDb ? 'Backup saved on this device.' : 'Backup saved on the server.';
		} catch (error) {
			dataMessage = errorMessage(error, 'Could not save a backup.');
		} finally {
			busyAction = null;
		}
	}

	function formatSize(bytes: number) {
		return bytes >= 1_000_000
			? `${(bytes / 1_000_000).toFixed(1)} MB`
			: `${Math.max(1, Math.round(bytes / 1000))} KB`;
	}

	function formatDate(iso: string) {
		const date = new Date(iso);
		return Number.isNaN(date.getTime())
			? 'an unknown date'
			: date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-6 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">SETTINGS</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Settings</h1>
			<p class="text-muted-foreground text-sm">Changes save as soon as you make them.</p>
		</header>

		<ListGroup title="Workout" description="How rest timers behave during a session.">
			{#snippet status()}
				<span
					class={cn(
						'flex items-center gap-1 text-xs transition-opacity',
						saveState === 'idle' && 'opacity-0',
						saveState === 'error' ? 'text-destructive' : 'text-muted-foreground'
					)}
					aria-live="polite"
				>
					{#if saveState === 'saving'}<Spinner
							class="size-3"
						/>Saving{:else if saveState === 'saved'}<CheckIcon
							class="text-primary size-3.5"
						/>Saved{:else if saveState === 'error'}Not saved{/if}
				</span>
			{/snippet}
			<ListRow
				icon={TimerIcon}
				label="Auto-start rest timer"
				description="Start the rest countdown when you log a set."
				labelFor="auto-rest"
			>
				{#snippet control()}
					<Switch
						id="auto-rest"
						checked={autoRest}
						onCheckedChange={toggle((v) => (autoRest = v))}
					/>
				{/snippet}
			</ListRow>
			<ListRow
				icon={ClockIcon}
				label="Default rest"
				description="Used when an exercise has no rest target."
				value={formatRest(defaultRestSeconds)}
			>
				{#snippet below()}
					<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Default rest">
						{#each restPresets as seconds (seconds)}
							<button
								type="button"
								role="radio"
								aria-checked={seconds === defaultRestSeconds}
								class={cn(
									'focus-visible:ring-ring/50 h-9 min-w-14 rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors outline-none focus-visible:ring-3',
									seconds === defaultRestSeconds
										? 'border-primary bg-primary/15 text-primary'
										: 'border-border text-muted-foreground hover:text-foreground hover:bg-muted'
								)}
								onclick={() => chooseRest(seconds)}>{formatRest(seconds)}</button
							>
						{/each}
					</div>
				{/snippet}
			</ListRow>
			<ListRow
				icon={BellRingIcon}
				label="Timer sound"
				description="Chime when rest finishes."
				labelFor="timer-sound"
			>
				{#snippet control()}
					<Switch
						id="timer-sound"
						checked={timerSound}
						onCheckedChange={toggle((v) => (timerSound = v))}
					/>
				{/snippet}
			</ListRow>
			<ListRow
				icon={VibrateIcon}
				label="Vibration"
				description="Buzz when rest finishes, where supported."
				labelFor="timer-vibration"
			>
				{#snippet control()}
					<Switch
						id="timer-vibration"
						checked={timerVibration}
						onCheckedChange={toggle((v) => (timerVibration = v))}
					/>
				{/snippet}
			</ListRow>
			<ListRow
				icon={LockIcon}
				label="Lock-screen alerts"
				description={lockScreenSupported
					? 'Get a notification when rest ends, even with the phone locked. On iPhone, add Ascend to the home screen first.'
					: 'This browser cannot show notifications. On iPhone, open Ascend from the home screen.'}
				labelFor="lock-screen-alerts"
			>
				{#snippet control()}
					<Switch
						id="lock-screen-alerts"
						checked={lockScreenAlerts}
						disabled={!lockScreenSupported || lockScreenBusy}
						onCheckedChange={toggleLockScreenAlerts}
					/>
				{/snippet}
			</ListRow>
			<ListRow
				icon={SunIcon}
				label="Keep screen awake"
				description="Stop the phone sleeping during a workout."
				labelFor="wake-lock"
			>
				{#snippet control()}
					<Switch
						id="wake-lock"
						checked={wakeLock}
						onCheckedChange={toggle((v) => (wakeLock = v))}
					/>
				{/snippet}
			</ListRow>
		</ListGroup>
		{#if saveError}<p class="text-destructive -mt-4 px-1 text-sm">{saveError}</p>{/if}
		{#if lockScreenMessage}<p class="text-destructive -mt-4 px-1 text-sm">
				{lockScreenMessage}
			</p>{/if}

		<ListGroup title="Units & display">
			<ListRow icon={WeightIcon} label="Weight" value="Kilograms" />
			<ListRow icon={MoonIcon} label="Theme" value="Dark" />
			<ListRow icon={GlobeIcon} label="Timezone" value={settings.timezone} />
		</ListGroup>

		<LockSettings />
		<AiSettingsGroup />

		{#if isLocalDb}
			<McpServerGroup />
		{/if}

		<ListGroup title="Data" description="Your history stays yours. Export it any time.">
			<ListRow
				icon={DownloadIcon}
				label="Full backup"
				description="Everything, including progress photos, as one JSON file."
				tone="primary"
			>
				{#snippet control()}
					<Button size="sm" disabled={busyAction !== null} onclick={exportBackup}>
						{#if busyAction === 'backup'}<Spinner data-icon="inline-start" />{/if}Export
					</Button>
				{/snippet}
			</ListRow>
			<ListRow
				icon={HistoryIcon}
				label="Automatic backups"
				description={latestBackup
					? `Saved daily ${isLocalDb ? 'on this device' : 'on the server'}. Last ${new Date(latestBackup.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} · ${automaticBackups.length} kept.`
					: `Saved daily ${isLocalDb ? 'on this device' : 'on the server'}, with the last two weeks kept. None yet.`}
			>
				{#snippet control()}
					<Button
						size="sm"
						variant="outline"
						disabled={busyAction !== null}
						onclick={makeBackupNow}
					>
						{#if busyAction === 'auto'}<Spinner data-icon="inline-start" />{/if}Back up now
					</Button>
				{/snippet}
				{#snippet below()}
					{#if automaticBackups.length}
						<ul class="flex flex-col gap-1">
							{#each automaticBackups.slice(0, 3) as backup (backup.name)}
								<li>
									{#if isLocalDb}
										<button
											type="button"
											class="text-muted-foreground hover:text-foreground flex w-full items-center justify-between gap-3 rounded-lg px-1 py-1 text-left text-xs"
											disabled={busyAction !== null}
											onclick={() => void exportAutomaticBackup(backup.name)}
											><span class="flex items-center gap-1.5"
												><DownloadIcon class="size-3.5" />{backup.name.slice(14, 24)}</span
											><span class="tabular-nums">{formatSize(backup.sizeBytes)}</span></button
										>
									{:else}
										<a
											href={`/backups/${backup.name}`}
											download
											class="text-muted-foreground hover:text-foreground flex items-center justify-between gap-3 rounded-lg px-1 py-1 text-xs"
											><span class="flex items-center gap-1.5"
												><DownloadIcon class="size-3.5" />{backup.name.slice(14, 24)}</span
											><span class="tabular-nums">{formatSize(backup.sizeBytes)}</span></a
										>
									{/if}
								</li>
							{/each}
						</ul>
					{/if}
				{/snippet}
			</ListRow>
			<ListRow
				icon={TableIcon}
				label="Spreadsheet export"
				description="One dataset as CSV for Sheets or Excel."
			>
				{#snippet below()}
					<div class="grid grid-cols-[1fr_auto] gap-2">
						<AppSelect id="csv-dataset" bind:value={csvDataset} options={csvOptions} />
						<Button variant="outline" disabled={busyAction !== null} onclick={exportCsv}>
							{#if busyAction === 'csv'}<Spinner data-icon="inline-start" />{:else}<DownloadIcon
									data-icon="inline-start"
								/>{/if}CSV
						</Button>
					</div>
				{/snippet}
			</ListRow>
			<ListRow
				icon={UploadIcon}
				label="Restore from backup"
				description="Replaces all current data. You'll confirm first."
			>
				{#snippet below()}
					{#if pendingRestore}
						<div
							class="border-destructive/40 bg-destructive/10 flex flex-col gap-3 rounded-xl border p-3"
							role="alertdialog"
							aria-labelledby="restore-title"
						>
							<div class="flex gap-2">
								<TriangleAlertIcon class="text-destructive mt-0.5 size-4 shrink-0" />
								<div class="flex flex-col gap-0.5">
									<p id="restore-title" class="text-sm font-medium">Replace all data?</p>
									<p class="text-muted-foreground text-xs">
										{pendingRestore.fileName} was exported {formatDate(pendingRestore.exportedAt)}.
										Everything in Ascend now will be replaced by it.
									</p>
								</div>
							</div>
							<div class="grid grid-cols-2 gap-2">
								<Button
									variant="outline"
									disabled={busyAction === 'restore'}
									onclick={() => (pendingRestore = null)}>Cancel</Button
								>
								<Button
									variant="destructive"
									disabled={busyAction === 'restore'}
									onclick={confirmRestore}
								>
									{#if busyAction === 'restore'}<Spinner data-icon="inline-start" />{/if}Replace
									data
								</Button>
							</div>
						</div>
					{:else}
						<FilePicker
							id="restore-backup"
							accept="application/json"
							label="Choose backup file"
							onchange={chooseRestoreFile}
						/>
					{/if}
				{/snippet}
			</ListRow>
		</ListGroup>
		{#if dataMessage}<p class="text-muted-foreground -mt-4 px-1 text-sm" aria-live="polite">
				{dataMessage}
			</p>{/if}

		<ListGroup title="About this install">
			<div class="bg-border grid grid-cols-3 gap-px">
				{#each recordTiles as tile (tile.table)}
					<div class="bg-card flex flex-col gap-0.5 px-3 py-3">
						<span class="text-lg font-semibold tabular-nums">
							{((dbInfo.tables as Record<string, number>)[tile.table] ?? 0).toLocaleString()}
						</span>
						<span class="text-muted-foreground text-xs">{tile.label}</span>
					</div>
				{/each}
			</div>
			<ListRow
				icon={DatabaseIcon}
				label="Database"
				description={`${totalRecords.toLocaleString()} records in total`}
				value={`Schema v${dbInfo.version}`}
			/>
			<ListRow
				icon={HistoryIcon}
				label="Offline queue"
				description="Workout changes saved on this device, waiting to sync."
				value={pendingOfflineSets === null
					? '—'
					: pendingOfflineSets === 0
						? 'All synced'
						: `${pendingOfflineSets} waiting`}
			/>
			<ListRow icon={SmartphoneIcon} label="App shell" value={serviceWorkerStatus} />
			<ListRow
				icon={appUpdater.available ? SparklesIcon : RefreshCwIcon}
				label="App updates"
				tone={appUpdater.available ? 'primary' : undefined}
				description={appUpdater.available
					? `v${appUpdater.currentVersion} installed · v${appUpdater.available.version} ready to install`
					: appUpdater.status === 'up_to_date'
						? `v${appUpdater.currentVersion} · Up to date${appUpdater.lastCheckedAt ? ` · Checked ${formatDate(appUpdater.lastCheckedAt)}` : ''}`
						: `v${appUpdater.currentVersion}${appUpdater.lastCheckedAt ? ` · Last checked ${formatDate(appUpdater.lastCheckedAt)}` : ' · Checks GitHub Releases automatically'}`}
			>
				{#snippet control()}
					<Button
						size="sm"
						variant="outline"
						disabled={appUpdater.status === 'checking' ||
							appUpdater.status === 'downloading' ||
							appUpdater.status === 'installing'}
						onclick={() => void appUpdater.checkForUpdates({ manual: true })}
					>
						{#if appUpdater.status === 'checking'}<Spinner
								data-icon="inline-start"
							/>Checking{:else}Check{/if}
					</Button>
				{/snippet}
				{#snippet below()}
					{#if appUpdater.available}
						{@const release = appUpdater.available}
						<div class="border-primary/30 bg-muted/30 flex flex-col gap-3 rounded-xl border p-3">
							<div class="flex flex-wrap items-center justify-between gap-2">
								<div class="flex items-center gap-2">
									<Badge variant="default">v{release.version}</Badge>
									{#if release.publishedAt}
										<span class="text-muted-foreground text-xs">
											{formatDate(release.publishedAt)}
										</span>
									{/if}
								</div>
								{#if release.apkSizeBytes > 0}
									<span class="text-muted-foreground text-xs tabular-nums">
										{formatSize(release.apkSizeBytes)}
									</span>
								{/if}
							</div>

							<ReleaseNotesList sections={release.sections} />

							{#if appUpdater.status === 'downloading'}
								<div class="flex flex-col gap-1.5">
									<Progress value={appUpdater.progressPercent} max={100} class="h-2" />
									<span class="text-muted-foreground text-xs tabular-nums">
										Downloading… {appUpdater.progressPercent}%
										{#if appUpdater.totalBytes > 0}
											({formatSize(appUpdater.downloadedBytes)} / {formatSize(
												appUpdater.totalBytes
											)})
										{/if}
									</span>
								</div>
							{:else if appUpdater.status === 'permission_required'}
								<div class="flex flex-col gap-2">
									<p class="text-muted-foreground text-xs">
										Allow Ascend to install updates in Android settings, then tap Install now.
									</p>
									<div class="grid grid-cols-2 gap-2">
										<Button size="sm" onclick={() => void appUpdater.openPermissionSettings()}>
											<ShieldAlertIcon data-icon="inline-start" />Allow installs
										</Button>
										<Button
											size="sm"
											variant="outline"
											onclick={() => void appUpdater.launchNativeInstaller()}
										>
											Install now
										</Button>
									</div>
								</div>
							{:else}
								<Button
									size="sm"
									disabled={appUpdater.status === 'installing'}
									onclick={() => void appUpdater.startUpdate()}
								>
									{#if appUpdater.status === 'installing'}
										<Spinner data-icon="inline-start" />Launching installer…
									{:else}
										<DownloadIcon data-icon="inline-start" />{appUpdater.isNativeAndroid
											? `Install v${release.version}`
											: `Download APK (v${release.version})`}
									{/if}
								</Button>
							{/if}
						</div>
					{/if}
					{#if appUpdater.error}
						<p class="text-destructive text-xs">{appUpdater.error}</p>
					{/if}
				{/snippet}
			</ListRow>
			<ListRow
				icon={ActivityIcon}
				label="Build"
				value={`v${appUpdater.currentVersion} · ${buildLabel}`}
			/>
		</ListGroup>

		<ListGroup title="Start over">
			<ListRow
				icon={Trash2Icon}
				label="Erase all data"
				description="Deletes every plan, workout, weigh-in, meal, goal, photo and setting on this install. The exercise library is reinstalled."
			>
				{#snippet control()}
					{#if !eraseOpen}
						<Button size="sm" variant="destructive" onclick={() => (eraseOpen = true)}
							>Erase…</Button
						>
					{/if}
				{/snippet}
				{#snippet below()}
					{#if eraseOpen}
						<div
							class="border-destructive/40 bg-destructive/10 flex flex-col gap-3 rounded-xl border p-3"
							role="alertdialog"
							aria-labelledby="erase-title"
							aria-describedby="erase-description"
						>
							<div class="flex gap-2">
								<TriangleAlertIcon class="text-destructive mt-0.5 size-4 shrink-0" />
								<div class="flex flex-col gap-0.5">
									<p id="erase-title" class="text-sm font-medium">This cannot be undone</p>
									<p id="erase-description" class="text-muted-foreground text-xs">
										Ascend will be exactly like a fresh install. Export a backup first if you might
										want any of it back.
									</p>
								</div>
							</div>
							<Button
								variant="outline"
								size="sm"
								disabled={busyAction !== null || erasing}
								onclick={exportBackup}
							>
								{#if busyAction === 'backup'}<Spinner
										data-icon="inline-start"
									/>{:else}<DownloadIcon data-icon="inline-start" />{/if}Export backup first
							</Button>
							<label for="erase-confirmation" class="text-sm">
								Type <span class="font-mono font-semibold">DELETE</span> to confirm
							</label>
							<Input
								id="erase-confirmation"
								bind:value={eraseConfirmation}
								autocomplete="off"
								autocapitalize="characters"
								spellcheck={false}
								placeholder="DELETE"
							/>
							<div class="grid grid-cols-2 gap-2">
								<Button variant="outline" disabled={erasing} onclick={closeErase}>Cancel</Button>
								<Button
									variant="destructive"
									disabled={erasing || eraseConfirmation.trim() !== 'DELETE'}
									onclick={eraseEverything}
								>
									{#if erasing}<Spinner data-icon="inline-start" />{/if}Erase everything
								</Button>
							</div>
							{#if eraseError}<p class="text-destructive text-sm">{eraseError}</p>{/if}
						</div>
					{/if}
				{/snippet}
			</ListRow>
		</ListGroup>
	</main>

	{#snippet pending()}
		<AppLoading label="Loading settings" />
	{/snippet}
</svelte:boundary>
