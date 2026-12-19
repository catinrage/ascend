<script lang="ts">
	import type { ReleaseNoteSection } from '$lib/domain/updater';

	let {
		sections,
		compact = false
	}: {
		sections: ReleaseNoteSection[];
		compact?: boolean;
	} = $props();
</script>

<div class="flex flex-col gap-3">
	{#each sections as section (section.title)}
		<div class="flex flex-col gap-1.5">
			<h4 class="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
				{section.title}
			</h4>
			<ul class="flex flex-col gap-1.5 text-sm leading-snug">
				{#each compact ? section.items.slice(0, 4) : section.items as item}
					<li class="text-foreground/90 flex items-start gap-2">
						<span class="bg-primary/70 mt-1.5 size-1.5 shrink-0 rounded-full"></span>
						<span>
							{#if item.scope}
								<span class="text-foreground font-medium">{item.scope}:</span>
							{/if}
							{item.text}
						</span>
					</li>
				{/each}
			</ul>
		</div>
	{/each}
</div>
