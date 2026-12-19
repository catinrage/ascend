<script lang="ts">
	import { page } from '$app/state';
	import ArrowDownToLineIcon from '@lucide/svelte/icons/arrow-down-to-line';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import XIcon from '@lucide/svelte/icons/x';
	import ReleaseNotesList from '$lib/components/ReleaseNotesList.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Progress } from '$lib/components/ui/progress';
	import { Spinner } from '$lib/components/ui/spinner';
	import { appUpdater } from '$lib/mobile/updater.svelte';

	let notesOpen = $state(false);

	const inActiveWorkout = $derived(page.url.pathname.startsWith('/train/active'));
	const isBusyInstall = $derived(
		appUpdater.status === 'downloading' ||
			appUpdater.status === 'permission_required' ||
			appUpdater.status === 'installing'
	);
	const visible = $derived(appUpdater.shouldShowPrompt && (!inActiveWorkout || isBusyInstall));

	function formatBytes(bytes: number): string {
		if (bytes <= 0) return '';
		return `${(bytes / 1_000_000).toFixed(1)} MB`;
	}

	function formatDate(iso: string): string {
		if (!iso) return '';
		const d = new Date(iso);
		return Number.isNaN(d.getTime())
			? ''
			: d.toLocaleDateString(undefined, { dateStyle: 'medium' });
	}
</script>

{#if visible && appUpdater.available}
	{@const release = appUpdater.available}
	<div class="px-4 pt-3">
		<div class="border-primary/30 bg-card flex flex-col gap-3 rounded-2xl border p-3.5 shadow-sm">
			<div class="flex items-start justify-between gap-2">
				<div class="flex items-start gap-2.5">
					<div
						class="bg-primary/15 text-primary mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl"
					>
						<SparklesIcon class="size-4" />
					</div>
					<div class="flex flex-col gap-0.5">
						<div class="flex flex-wrap items-center gap-1.5">
							<span class="text-sm font-semibold">Ascend v{release.version} is ready</span>
							{#if release.apkSizeBytes > 0}
								<Badge variant="secondary" class="text-[11px] tabular-nums">
									{formatBytes(release.apkSizeBytes)}
								</Badge>
							{/if}
						</div>
						<p class="text-muted-foreground text-xs">
							{#if appUpdater.status === 'downloading'}
								Downloading update… {appUpdater.progressPercent}%
								{#if appUpdater.totalBytes > 0}
									({formatBytes(appUpdater.downloadedBytes)} / {formatBytes(appUpdater.totalBytes)})
								{/if}
							{:else if appUpdater.status === 'permission_required'}
								Allow Ascend to install updates in Android settings, then return here.
							{:else if appUpdater.status === 'installing'}
								Confirm the update in Android's installer prompt. Your workout data stays intact.
							{:else}
								Installed v{appUpdater.currentVersion} · Updates in place without touching your data.
							{/if}
						</p>
					</div>
				</div>

				{#if !isBusyInstall}
					<button
						type="button"
						aria-label="Dismiss update reminder"
						class="text-muted-foreground hover:text-foreground -mt-1 -mr-1 rounded-lg p-1.5 transition-colors"
						onclick={() => appUpdater.dismissCurrentUpdate()}
					>
						<XIcon class="size-4" />
					</button>
				{/if}
			</div>

			{#if appUpdater.status === 'downloading'}
				<Progress value={appUpdater.progressPercent} max={100} class="h-2" />
			{:else if appUpdater.status === 'permission_required'}
				<div class="flex flex-wrap items-center gap-2">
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
			{:else}
				<div class="flex items-center justify-between gap-2">
					<Button
						size="sm"
						variant="ghost"
						class="h-8 px-2.5 text-xs"
						onclick={() => (notesOpen = true)}
					>
						What's new
					</Button>
					<div class="flex items-center gap-2">
						<Button
							size="sm"
							variant="outline"
							disabled={appUpdater.status === 'installing'}
							onclick={() => appUpdater.dismissCurrentUpdate()}
						>
							Later
						</Button>
						<Button
							size="sm"
							disabled={appUpdater.status === 'installing'}
							onclick={() => void appUpdater.startUpdate()}
						>
							{#if appUpdater.status === 'installing'}
								<Spinner data-icon="inline-start" />Installing…
							{:else}
								<ArrowDownToLineIcon data-icon="inline-start" />Update
							{/if}
						</Button>
					</div>
				</div>
			{/if}

			{#if appUpdater.error}
				<p class="text-destructive text-xs">{appUpdater.error}</p>
			{/if}
		</div>
	</div>

	<Dialog.Root bind:open={notesOpen}>
		<Dialog.Content class="max-h-[85dvh] overflow-y-auto sm:max-w-md">
			<Dialog.Header>
				<div class="flex items-center gap-2">
					<Badge variant="outline">v{release.version}</Badge>
					{#if formatDate(release.publishedAt)}
						<span class="text-muted-foreground text-xs">{formatDate(release.publishedAt)}</span>
					{/if}
				</div>
				<Dialog.Title>{release.name}</Dialog.Title>
				<Dialog.Description>
					Installed v{appUpdater.currentVersion}
					{#if release.apkSizeBytes > 0}
						· Download size {formatBytes(release.apkSizeBytes)}
					{/if}
				</Dialog.Description>
			</Dialog.Header>

			<div class="border-border bg-muted/30 max-h-[45dvh] overflow-y-auto rounded-xl border p-3">
				<ReleaseNotesList sections={release.sections} />
			</div>

			<div class="flex items-center justify-between pt-1">
				<a
					href={release.htmlUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
				>
					GitHub Release <ExternalLinkIcon class="size-3" />
				</a>
			</div>

			<Dialog.Footer class="grid grid-cols-2 gap-2">
				<Button variant="outline" onclick={() => (notesOpen = false)}>Close</Button>
				<Button
					disabled={appUpdater.status === 'downloading' || appUpdater.status === 'installing'}
					onclick={() => {
						notesOpen = false;
						void appUpdater.startUpdate();
					}}
				>
					<ArrowDownToLineIcon data-icon="inline-start" />Update now
				</Button>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>
{/if}
