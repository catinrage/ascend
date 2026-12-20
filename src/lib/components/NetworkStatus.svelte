<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import CloudOffIcon from '@lucide/svelte/icons/cloud-off';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { Button } from '$lib/components/ui/button';
	import { Spinner } from '$lib/components/ui/spinner';
	import { offlineWorkout } from '$lib/client/offline/workoutSync.svelte';

	const isLocalDb = typeof __ASCEND_LOCAL_DB__ !== 'undefined' && __ASCEND_LOCAL_DB__;
	const pendingLabel = $derived(
		`${offlineWorkout.pendingCount} offline ${offlineWorkout.pendingCount === 1 ? 'change' : 'changes'}`
	);
</script>

{#if !isLocalDb}
	{#if !offlineWorkout.online}
		<div
			class="bg-secondary text-secondary-foreground sticky top-0 z-30 flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium"
		>
			<WifiOffIcon class="size-3.5 shrink-0" />
			<span>
				{#if offlineWorkout.pendingCount > 0}
					Offline · {pendingLabel} saved on this device
				{:else}
					Offline · workouts run on this device and sync when connection returns
				{/if}
			</span>
		</div>
	{:else if offlineWorkout.syncing}
		<div
			class="bg-secondary text-secondary-foreground sticky top-0 z-30 flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium"
			role="status"
		>
			<Spinner class="size-3.5 shrink-0" />
			<span>
				{#if offlineWorkout.pendingCount > 0}
					Syncing {pendingLabel}…
				{:else}
					Finishing sync…
				{/if}
			</span>
		</div>
	{:else if offlineWorkout.pendingCount > 0}
		<div
			class="bg-secondary text-secondary-foreground sticky top-0 z-30 flex items-center justify-between gap-2 px-4 py-2 text-xs font-medium"
			role="status"
		>
			<span class="flex items-center gap-2">
				<CloudOffIcon class="size-3.5 shrink-0" />
				{pendingLabel} waiting to sync
			</span>
			<Button
				variant="outline"
				size="sm"
				class="h-6 px-2 text-xs"
				onclick={() => void offlineWorkout.syncQueue()}
			>
				Sync now
			</Button>
		</div>
	{:else if offlineWorkout.justSyncedNotice}
		<div
			class="bg-highlight/15 text-highlight sticky top-0 z-30 flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium"
			role="status"
		>
			<CheckIcon class="size-3.5 shrink-0" />
			<span>{offlineWorkout.justSyncedNotice}</span>
		</div>
	{/if}
{/if}
