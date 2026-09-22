<script lang="ts">
	import { goto } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import { Spinner } from '$lib/components/ui/spinner';
	import PinPad from '$lib/components/PinPad.svelte';
	import { unlock } from '$lib/features/auth/auth.remote';

	let pin = $state('');
	let error = $state('');
	let busy = $state(false);

	async function submit(p: string) {
		error = '';
		busy = true;
		try {
			await unlock({ pin: p });
			await goto('/today', { replaceState: true });
		} catch (e) {
			error = e instanceof Error ? e.message : 'Unlock failed';
			pin = '';
		} finally {
			busy = false;
		}
	}
</script>

<div class="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-8 p-6">
	<div class="text-center">
		<img src="/brand/ascend-logo.png" alt="Ascend" class="mx-auto mb-4 size-16 object-contain" />
		<h1 class="text-2xl font-bold tracking-widest">ASCEND</h1>
		<p class="text-muted-foreground mt-2 text-sm">Personal training system</p>
	</div>

	<PinPad bind:pin onComplete={submit} />

	{#if error}
		<p role="alert" class="text-destructive text-sm font-medium">{error}</p>
	{/if}

	<div class="w-full">
		<Button class="h-12 w-full" disabled={busy || pin.length !== 4} onclick={() => submit(pin)}>
			{#if busy}<Spinner data-icon="inline-start" />{/if}
			{busy ? 'Unlocking…' : 'Unlock'}
		</Button>
		<p class="text-muted-foreground mt-3 text-center text-xs">
			Default PIN is 1234 — change it in Settings.
		</p>
	</div>
</div>
