<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import AscendLogo from '$lib/components/brand/AscendLogo.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import * as Field from '$lib/components/ui/field';
	import { lock, access, lockNow } from '$lib/client/lock.svelte';
	import { codePattern, idleMs } from '$lib/domain/lock';
	let { children }: { children: Snippet } = $props();
	let code = $state('');
	let busy = $state(false);
	let error = $state('');
	let last = Date.now();
	async function refresh(active = false) {
		try {
			await access(undefined, active);
		} catch {
			lock.problem = 'Could not check the app lock. Reconnect and try again.';
		}
	}
	onMount(() => {
		void refresh();
		let sent = last;
		function tick() {
			if (!lock.ready || busy || lock.locked) return;
			if (lock.enabled && Date.now() - last >= idleMs) {
				void lockNow();
				return;
			}
			if (!__ASCEND_LOCAL_DB__ && document.visibilityState === 'visible' && last > sent) {
				sent = last;
				void refresh(true);
			}
		}
		function activity() {
			if (lock.enabled && Date.now() - last >= idleMs) {
				tick();
				return;
			}
			last = Date.now();
		}
		function visible() {
			if (document.visibilityState === 'visible' && !lock.locked) {
				tick();
				if (!lock.locked && !__ASCEND_LOCAL_DB__) void refresh();
			}
		}
		const timer = setInterval(tick, 30000);
		function changed(e: StorageEvent) {
			if (e.key !== 'ascend.lock-change') return;
			lock.locked = true;
			void refresh();
		}
		window.addEventListener('storage', changed);
		window.addEventListener('pointerdown', activity, true);
		window.addEventListener('keydown', activity, true);
		document.addEventListener('visibilitychange', visible);
		return () => {
			clearInterval(timer);
			window.removeEventListener('storage', changed);
			window.removeEventListener('pointerdown', activity, true);
			window.removeEventListener('keydown', activity, true);
			document.removeEventListener('visibilitychange', visible);
		};
	});
	async function unlock() {
		busy = true;
		error = '';
		try {
			await access({ action: 'unlock', code });
			last = Date.now();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not unlock.';
		} finally {
			code = '';
			busy = false;
		}
	}
</script>

{#if lock.ready && !lock.locked}
	{@render children()}
{:else}
	<main class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
		<AscendLogo class="mx-auto h-16 w-auto" />
		{#if lock.ready}
			<form
				class="flex flex-col gap-4"
				onsubmit={(e) => {
					e.preventDefault();
					void unlock();
				}}
			>
				<h1 class="text-center text-2xl font-semibold">Unlock Ascend</h1>
				<Field.Field>
					<Field.Label for="unlock">Passcode</Field.Label>
					<Input
						id="unlock"
						type="password"
						maxlength={4}
						autocomplete="off"
						autocapitalize="off"
						bind:value={code}
					/>
				</Field.Field>
				{#if error}<p role="alert" class="text-destructive text-sm">{error}</p>{/if}
				<Button type="submit" disabled={busy || !codePattern.test(code)}>Unlock</Button>
			</form>
		{/if}
		{#if lock.problem}
			<p role="alert">{lock.problem}</p>
			{#if !lock.ready}<Button onclick={() => refresh()}>Retry</Button>{/if}
		{/if}
	</main>
{/if}
