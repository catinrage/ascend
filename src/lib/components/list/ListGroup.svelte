<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		description,
		status,
		children
	}: {
		title: string;
		description?: string;
		status?: Snippet;
		children: Snippet;
	} = $props();
</script>

<section class="flex flex-col gap-2">
	<div class="flex items-end justify-between gap-3 px-1">
		<div class="flex flex-col gap-0.5">
			<h2 class="text-muted-foreground text-xs font-semibold tracking-wider uppercase">{title}</h2>
			{#if description}<p class="text-muted-foreground/80 text-xs">{description}</p>{/if}
		</div>
		{@render status?.()}
	</div>
	<div
		class="bg-card border-border divide-border flex flex-col divide-y overflow-hidden rounded-2xl border"
	>
		{@render children()}
	</div>
</section>
