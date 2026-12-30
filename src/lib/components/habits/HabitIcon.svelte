<script lang="ts">
	import Circle from '@lucide/svelte/icons/circle';
	import Heart from '@lucide/svelte/icons/heart';
	import Droplet from '@lucide/svelte/icons/droplet';
	import Dumbbell from '@lucide/svelte/icons/dumbbell';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import Book from '@lucide/svelte/icons/book-open';
	import Steps from '@lucide/svelte/icons/footprints';
	import Apple from '@lucide/svelte/icons/apple';
	import Timer from '@lucide/svelte/icons/timer';
	import type { HabitConfig } from '$lib/schemas/habits';
	let { config }: { config: HabitConfig } = $props();
	const marks = {
		check: Circle,
		heart: Heart,
		water: Droplet,
		gym: Dumbbell,
		moon: Moon,
		sun: Sun,
		book: Book,
		steps: Steps,
		apple: Apple,
		timer: Timer
	};
	const palette = {
		Mint: 'var(--highlight)',
		Gold: 'var(--warning)',
		Rose: 'var(--destructive)',
		Sky: 'oklch(80% 0.13 235)',
		Lilac: 'oklch(80% 0.12 300)'
	};
	const Mark = $derived(marks[config.icon]);
</script>

<span
	aria-hidden="true"
	class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-current/10"
	style:color={palette[config.color]}><Mark class="size-5" /></span
>
