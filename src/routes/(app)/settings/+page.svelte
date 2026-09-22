<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { getSettings } from '$lib/features/settings/settings.remote';
	import { getBackup, getDbInfo, restoreBackup } from '$lib/features/backup/backup.remote';

	const settings = $derived(await getSettings());
	const dbInfo = $derived(await getDbInfo());

	let backupMessage = $state('');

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
			<Card.Header><Card.Title>Data</Card.Title></Card.Header>
			<Card.Content class="flex flex-col gap-3">
				<Button class="w-full" variant="secondary" onclick={doExport}>Export Ascend Backup</Button>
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
