<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { lock, access, lockNow } from '$lib/client/lock.svelte';
	import { codePattern } from '$lib/domain/lock';
	let current = $state(''),
		next = $state(''),
		repeat = $state(''),
		message = $state(''),
		busy = $state(false);
	async function save(disable = false) {
		busy = true;
		try {
			await access(
				disable
					? { action: 'disable', code: current }
					: { action: 'set', code: lock.enabled ? current : undefined, next }
			);
			current = next = repeat = '';
			message = disable ? 'Passcode removed.' : 'Passcode saved.';
		} catch (e) {
			message = e instanceof Error ? e.message : 'Could not update passcode.';
		} finally {
			busy = false;
		}
	}
</script>

<Card.Root size="sm">
	<Card.Header>
		<Card.Title>App lock</Card.Title>
		<Card.Description
			>Use four letters or numbers. Uppercase and lowercase differ. Locks after 15 minutes of
			inactivity. {__ASCEND_LOCAL_DB__
				? 'Applies to this installation.'
				: 'Applies to this server.'} Keep your code safe. Backups exclude it.</Card.Description
		>
		{#if lock.enabled}<Card.Action
				><Button variant="outline" onclick={lockNow}>Lock now</Button></Card.Action
			>{/if}
	</Card.Header>
	<Card.Content>
		<details>
			<summary class="cursor-pointer text-sm font-medium"
				>{lock.enabled ? 'Change or remove passcode' : 'Set a passcode'}</summary
			>
			<form
				class="mt-4 flex flex-col gap-3"
				onsubmit={(e) => {
					e.preventDefault();
					void save();
				}}
			>
				<Field.Group>
					{#if lock.enabled}
						<Field.Field
							><Field.Label for="current-code">Current passcode</Field.Label><Input
								id="current-code"
								type="password"
								autocomplete="off"
								autocapitalize="off"
								maxlength={4}
								bind:value={current}
							/></Field.Field
						>
					{/if}
					<Field.Field
						><Field.Label for="new-code">New passcode</Field.Label><Input
							id="new-code"
							type="password"
							autocomplete="new-password"
							autocapitalize="off"
							maxlength={4}
							bind:value={next}
						/></Field.Field
					>
					<Field.Field
						><Field.Label for="confirm-code">Confirm passcode</Field.Label><Input
							id="confirm-code"
							type="password"
							autocomplete="new-password"
							autocapitalize="off"
							maxlength={4}
							bind:value={repeat}
						/></Field.Field
					>
				</Field.Group>
				{#if repeat.length === 4 && next !== repeat}<p class="text-destructive text-sm">
						Passcodes don’t match.
					</p>{/if}
				<Button
					type="submit"
					disabled={busy ||
						!codePattern.test(next) ||
						next !== repeat ||
						(lock.enabled && !codePattern.test(current))}>Save passcode</Button
				>
				{#if lock.enabled}<Button
						variant="ghost"
						disabled={busy || !codePattern.test(current)}
						onclick={() => save(true)}>Remove passcode</Button
					>{/if}
				<p role="status" class="text-muted-foreground text-sm">{message}</p>
			</form>
		</details>
	</Card.Content>
</Card.Root>
