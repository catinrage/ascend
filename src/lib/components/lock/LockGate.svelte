<script lang="ts">
	import { onMount, tick, type Snippet } from 'svelte';
	import Summit from '$lib/components/brand/Summit.svelte';
	import AscendLogo from '$lib/components/brand/AscendLogo.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import * as Field from '$lib/components/ui/field';
	import { lock, access, lockNow } from '$lib/client/lock.svelte';
	import { codePattern, idleMs } from '$lib/domain/lock';
	let { children }: { children: Snippet } = $props();
	let input = $state<HTMLInputElement | null>(null);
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
	$effect(() => {
		input?.focus({ preventScroll: true });
	});

	async function enter(field: HTMLInputElement) {
		if (busy) return;
		error = '';
		const candidate = field.value.replace(/[^a-zA-Z0-9]/g, '');
		if (field.value !== candidate) field.value = code = candidate;
		if (!codePattern.test(candidate)) return;
		busy = true;
		try {
			await access({ action: 'unlock', code: candidate });
			last = Date.now();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not unlock.';
		} finally {
			code = '';
			busy = false;
			await tick();
			input?.focus({ preventScroll: true });
		}
	}
</script>

{#if lock.ready && !lock.locked}
	{@render children()}
{:else}
	<main class="flex min-h-dvh flex-col items-center justify-center gap-4 py-6 text-center">
		{#if lock.ready}
			<div class="landscape w-full max-w-xl">
				<Summit progress={code.length / 4} class="w-full" />
			</div>
			<div class="flex w-full max-w-sm flex-col items-center px-6">
				<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">Unlock Ascend</h1>
				<p id="passcode-help" class="text-muted-foreground mt-2 text-sm">
					Enter your 4-character passcode
				</p>
				<Field.Field class="mt-7 max-w-72">
					<Field.Label class="sr-only" for="unlock">Passcode</Field.Label>
					<div class="slots relative grid grid-cols-4 gap-3" class:failed={!!error}>
						{#each [0, 1, 2, 3] as index (index)}
							<div
								class="slot bg-card border-input grid aspect-[5/6] place-items-center rounded-xl border"
								class:filled={index < code.length}
								class:current={index === code.length}
								aria-hidden="true"
							>
								{#if index < code.length}
									<span class="dot bg-highlight size-3.5 rounded-full"></span>
								{:else}
									<span class="placeholder bg-muted-foreground/50 size-1.5 rounded-full"></span>
								{/if}
							</div>
						{/each}
						<Input
							bind:ref={input}
							class="absolute inset-0 size-full cursor-text opacity-0"
							id="unlock"
							type="password"
							maxlength={4}
							autocomplete="off"
							autocapitalize="off"
							spellcheck={false}
							aria-describedby="passcode-help passcode-status"
							aria-invalid={!!error}
							readonly={busy}
							bind:value={code}
							onclick={(event) => event.currentTarget.setSelectionRange(code.length, code.length)}
							oninput={(event) => enter(event.currentTarget)}
						/>
					</div>
				</Field.Field>
				<p id="passcode-status" role="status" class="text-muted-foreground mt-4 min-h-12 text-sm">
					{#if error}<span class="text-destructive">{error}</span>{:else if busy}Checking passcode…{/if}
				</p>
			</div>
		{:else}
			<AscendLogo class="h-14 w-auto" />
		{/if}
		{#if lock.problem}
			<p class="px-6 text-sm" role="alert">{lock.problem}</p>
			{#if !lock.ready}<Button onclick={() => refresh()}>Retry</Button>{/if}
		{/if}
	</main>
{/if}

<style>
	.slots {
		--accent-color: var(--highlight);
	}
	.slots.failed {
		--accent-color: var(--destructive);
	}
	.slots:focus-within .current {
		border-color: var(--accent-color);
		outline: 3px solid color-mix(in srgb, var(--accent-color) 16%, transparent);
	}
	.slots:focus-within .current .placeholder {
		width: 2px;
		height: 1.4rem;
		background: var(--accent-color);
	}
	.filled {
		background: color-mix(in srgb, var(--highlight) 10%, var(--card));
		border-color: color-mix(in srgb, var(--highlight) 48%, var(--card));
	}
	.failed .slot:not(.current) {
		border-color: var(--destructive);
	}
	@media (max-height: 530px) {
		.landscape {
			display: none;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.dot {
			animation: fill-slot 240ms cubic-bezier(0.16, 1, 0.3, 1);
		}
		.failed {
			animation: retry 300ms ease-out;
		}
	}
	@keyframes fill-slot {
		from {
			transform: scale(0.4);
		}
		60% {
			transform: scale(1.25);
		}
	}
	@keyframes retry {
		25%,
		75% {
			transform: translateX(-4px);
		}
		50% {
			transform: translateX(4px);
		}
	}
</style>
