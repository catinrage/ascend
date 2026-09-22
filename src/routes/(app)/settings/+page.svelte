<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { changePin, getSettings, lock } from '$lib/features/auth/auth.remote';
	import { getBackup, getDbInfo, restoreBackup } from '$lib/features/backup/backup.remote';
	import { goto } from '$app/navigation';

	const settings = $derived(await getSettings());
	const dbInfo = $derived(await getDbInfo());

	let currentPin = $state('');
	let newPin = $state('');
	let pinMessage = $state('');
	let busy = $state(false);

	let backupMessage = $state('');

	async function doChangePin() {
		pinMessage = '';
		busy = true;
		try {
			await changePin({ currentPin, newPin });
			pinMessage = 'PIN changed';
			currentPin = '';
			newPin = '';
		} catch (e) {
			pinMessage = e instanceof Error ? e.message : 'Failed';
		} finally {
			busy = false;
		}
	}

	async function doLock() {
		await lock();
		await goto('/unlock');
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
			<Card.Header><Card.Title>Security</Card.Title></Card.Header>
			<Card.Content class="flex flex-col gap-4">
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="current-pin">Current PIN</Field.FieldLabel>
						<Input
							id="current-pin"
							bind:value={currentPin}
							inputmode="numeric"
							maxlength={4}
							placeholder="••••"
							type="password"
						/>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="new-pin">New PIN</Field.FieldLabel>
						<Input
							id="new-pin"
							bind:value={newPin}
							inputmode="numeric"
							maxlength={4}
							placeholder="••••"
							type="password"
						/>
					</Field.Field>
				</Field.FieldGroup>
				<Button
					class="w-full"
					disabled={busy || currentPin.length !== 4 || newPin.length !== 4}
					onclick={doChangePin}
				>
					{#if busy}<Spinner data-icon="inline-start" />{/if}
					{busy ? 'Changing…' : 'Change PIN'}
				</Button>
				{#if pinMessage}<p class="text-muted-foreground text-sm">{pinMessage}</p>{/if}
				<Button class="w-full" variant="secondary" onclick={doLock}>Lock now</Button>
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
