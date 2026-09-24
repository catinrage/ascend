<script lang="ts">
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Spinner } from '$lib/components/ui/spinner';

	let {
		open = $bindable(false),
		loggedSets,
		busy,
		error,
		onConfirm
	}: {
		open?: boolean;
		/** Sets logged in this workout, including ones not synced yet. */
		loggedSets: number;
		busy: boolean;
		error: string;
		onConfirm: () => void;
	} = $props();
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-sm">
		<Dialog.Header>
			<Dialog.Title>Cancel this workout?</Dialog.Title>
			<Dialog.Description>
				{loggedSets === 0
					? 'Nothing has been logged yet. The workout is removed as if you never started it.'
					: `The ${loggedSets} ${loggedSets === 1 ? 'set' : 'sets'} you logged will be deleted and nothing from this session is kept. To keep ${loggedSets === 1 ? 'it' : 'them'}, finish the workout instead.`}
			</Dialog.Description>
		</Dialog.Header>
		{#if error}<p class="text-destructive text-sm">{error}</p>{/if}
		<Dialog.Footer class="grid grid-cols-2 gap-2">
			<Button variant="outline" disabled={busy} onclick={() => (open = false)}>Keep workout</Button>
			<Button variant="destructive" disabled={busy} onclick={onConfirm}>
				{#if busy}<Spinner data-icon="inline-start" />{:else}<TrashIcon
						data-icon="inline-start"
					/>{/if}Cancel workout
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
