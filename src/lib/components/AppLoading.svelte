<script lang="ts">
	import { Skeleton } from '$lib/components/ui/skeleton';

	let { label = 'Preparing your space' }: { label?: string } = $props();
</script>

<section
	class="flex min-h-[70dvh] flex-col items-center justify-center gap-5 px-6 py-10"
	role="status"
	aria-live="polite"
>
	<div
		class="bg-card border-border relative flex size-24 items-center justify-center rounded-3xl border shadow-sm"
	>
		<svg viewBox="0 0 96 96" class="size-16 overflow-visible" fill="none" aria-hidden="true">
			<circle
				class="orbit"
				cx="48"
				cy="48"
				r="41"
				stroke="var(--primary)"
				stroke-opacity=".22"
				stroke-width="1.5"
				stroke-dasharray="10 12"
			/>
			<circle cx="48" cy="48" r="31" stroke="var(--border)" stroke-width="1.5" />
			<path
				class="climb"
				d="M27 59 43 43l9 9 17-20"
				stroke="var(--primary)"
				stroke-width="5"
				stroke-linecap="round"
				stroke-linejoin="round"
				stroke-dasharray="68"
			/>
			<path
				class="peak"
				d="M56 32h13v13"
				stroke="var(--primary)"
				stroke-width="5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
	</div>
	<div class="text-center">
		<p class="text-foreground text-lg font-semibold tracking-tight">Ascend</p>
		<p class="text-muted-foreground mt-1 text-sm">{label}</p>
	</div>
	<div class="flex w-full max-w-72 flex-col gap-2" aria-hidden="true">
		<Skeleton class="h-3 w-2/3 self-center" />
		<Skeleton class="h-20 w-full rounded-xl" />
		<Skeleton class="h-3 w-1/2" />
	</div>
</section>

<style>
	.orbit {
		transform-origin: 48px 48px;
		animation: turn 5s linear infinite;
	}
	.climb {
		animation: draw 2.2s ease-in-out infinite;
	}
	.peak {
		animation: glow 2.2s ease-in-out infinite;
	}
	@keyframes turn {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes draw {
		0% {
			stroke-dashoffset: 68;
			opacity: 0.35;
		}
		55%,
		80% {
			stroke-dashoffset: 0;
			opacity: 1;
		}
		100% {
			stroke-dashoffset: -68;
			opacity: 0.35;
		}
	}
	@keyframes glow {
		0%,
		30% {
			opacity: 0.25;
		}
		70%,
		100% {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.orbit,
		.climb,
		.peak {
			animation: none;
		}
		.climb {
			stroke-dashoffset: 0;
		}
	}
</style>
