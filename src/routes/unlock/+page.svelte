<script lang="ts">
	import { goto } from '$app/navigation';
	import LockKeyholeIcon from '@lucide/svelte/icons/lock-keyhole';
	import PinPad from '$lib/components/PinPad.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Spinner } from '$lib/components/ui/spinner';
	import { unlock } from '$lib/features/auth/auth.remote';
	import { fade, fly } from 'svelte/transition';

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

<main class="relative isolate flex min-h-dvh items-center justify-center overflow-hidden px-5 py-8">
	<div class="bg-primary/15 absolute -top-28 -left-24 -z-10 size-72 rounded-full blur-3xl"></div>
	<div class="bg-secondary absolute -right-28 -bottom-32 -z-10 size-80 rounded-full blur-3xl"></div>

	<div in:fly={{ y: 24, duration: 460 }} class="w-full max-w-sm">
		<Card.Root
			class="border-border/70 bg-card/95 shadow-background/40 w-full rounded-3xl border py-7 shadow-2xl backdrop-blur"
		>
			<Card.Header class="items-center gap-3 px-7 text-center">
				<div
					class="bg-primary/12 ring-primary/20 flex size-16 items-center justify-center rounded-2xl p-2 ring-1"
				>
					<img
						src="/brand/ascend-icon.png"
						alt="Ascend"
						class="size-full rounded-xl object-cover"
					/>
				</div>
				<div class="space-y-1">
					<Card.Title class="text-xl tracking-tight">Welcome back</Card.Title>
					<Card.Description>Enter your 4-digit PIN to continue.</Card.Description>
				</div>
			</Card.Header>

			<Card.Content class="gap-6 px-7 pt-2">
				<PinPad bind:pin disabled={busy} invalid={Boolean(error)} onEdit={() => (error = '')} />

				{#if error}
					<p
						in:fade={{ duration: 160 }}
						role="alert"
						class="text-destructive text-center text-sm font-medium"
					>
						{error}
					</p>
				{/if}
			</Card.Content>

			<Card.Footer class="flex-col gap-3 px-7 pt-1">
				<Button
					class="h-12 w-full rounded-xl"
					disabled={busy || pin.length !== 4}
					onclick={() => submit(pin)}
				>
					{#if busy}
						<Spinner data-icon="inline-start" />
						Unlocking…
					{:else}
						<LockKeyholeIcon data-icon="inline-start" />
						Unlock Ascend
					{/if}
				</Button>
				<p class="text-muted-foreground text-center text-xs">
					Your training data stays on this device.
				</p>
			</Card.Footer>
		</Card.Root>
	</div>
</main>
