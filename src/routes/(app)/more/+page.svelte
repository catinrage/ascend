<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';

	const links = [
		{ href: '/nutrition', label: 'Nutrition', note: 'Phase 10' },
		{ href: '/exercises', label: 'Exercises', note: 'Phase 2' },
		{ href: '/equipment', label: 'Equipment', note: 'Phase 2' },
		{ href: '/timers', label: 'Timers', note: 'Phase 5' },
		{ href: '/goals', label: 'Goals', note: 'Phase 9' },
		{ href: '/calendar', label: 'Calendar', note: 'Phase 7' },
		{ href: '/settings', label: 'Settings', note: 'Foundation' }
	];
</script>

<main class="flex flex-col gap-4 p-4">
	<h1 class="text-xl font-bold">More</h1>
	<Card.Root>
		<Card.Content class="p-0">
			<ul class="flex flex-col">
				{#each links as l}
					<li>
						<a
							href={l.href}
							class="flex items-center justify-between gap-3 border-b px-4 py-3 text-base last:border-0"
						>
							<span>{l.label}</span>
							<span class="text-muted-foreground flex items-center gap-1 text-xs"
								>{l.note}<ChevronRightIcon /></span
							>
						</a>
					</li>
				{/each}
			</ul>
		</Card.Content>
	</Card.Root>
</main>
