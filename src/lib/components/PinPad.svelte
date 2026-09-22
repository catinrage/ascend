<script lang="ts">
	let { pin = $bindable(''), onComplete }: { pin: string; onComplete?: (pin: string) => void } =
		$props();

	function press(d: string) {
		if (pin.length >= 4) return;
		pin = (pin + d).slice(0, 4);
		if (pin.length === 4) onComplete?.(pin);
	}

	function backspace() {
		pin = pin.slice(0, -1);
	}
</script>

<div class="flex flex-col items-center gap-6">
	<div class="flex gap-4" aria-label="PIN dots">
		{#each [0, 1, 2, 3] as i}
			<div class="h-4 w-4 rounded-full {i < pin.length ? 'bg-emerald-400' : 'bg-zinc-700'}"></div>
		{/each}
	</div>
	<div class="grid w-full max-w-64 grid-cols-3 gap-3">
		{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as d}
			<button
				type="button"
				aria-label="Digit {d}"
				onclick={() => press(d)}
				class="flex h-16 items-center justify-center rounded-2xl bg-zinc-900 text-2xl font-semibold text-zinc-100 active:scale-95 active:bg-zinc-800"
			>
				{d}
			</button>
		{/each}
		<div></div>
		<button
			type="button"
			aria-label="Digit 0"
			onclick={() => press('0')}
			class="flex h-16 items-center justify-center rounded-2xl bg-zinc-900 text-2xl font-semibold text-zinc-100 active:scale-95 active:bg-zinc-800"
		>
			0
		</button>
		<button
			type="button"
			aria-label="Backspace"
			onclick={backspace}
			class="flex h-16 items-center justify-center rounded-2xl bg-zinc-900 text-xl text-zinc-400 active:scale-95 active:bg-zinc-800"
		>
			⌫
		</button>
	</div>
</div>
