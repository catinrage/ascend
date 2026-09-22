<script lang="ts">
	import { page } from '$app/state';
	import BarChart3Icon from '@lucide/svelte/icons/bar-chart-3';
	import CalendarDaysIcon from '@lucide/svelte/icons/calendar-days';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import ScaleIcon from '@lucide/svelte/icons/scale';
	import { cn } from '$lib/utils';

	const tabs = [
		{ href: '/today', label: 'Today', icon: CalendarDaysIcon },
		{ href: '/train', label: 'Train', icon: DumbbellIcon },
		{ href: '/progress', label: 'Progress', icon: BarChart3Icon },
		{ href: '/body', label: 'Body', icon: ScaleIcon },
		{ href: '/more', label: 'More', icon: EllipsisIcon }
	];

	const current = $derived(page.url.pathname);

	function isActive(href: string): boolean {
		if (href === '/today') return current === '/' || current === href;
		if (href === '/more') {
			return ['/more', '/exercises', '/equipment', '/nutrition', '/goals', '/settings'].some(
				(path) => current.startsWith(path)
			);
		}
		return current.startsWith(href);
	}
</script>

<nav
	aria-label="Main navigation"
	class="border-border/70 bg-background/95 fixed inset-x-0 bottom-0 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
>
	<div class="mx-auto grid w-full max-w-md grid-cols-5 px-2">
		{#each tabs as tab}
			{@const active = isActive(tab.href)}
			<a
				href={tab.href}
				class={cn(
					'focus-visible:ring-ring focus-visible:ring-offset-background flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium transition-all duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none',
					active
						? 'bg-primary/10 text-primary -translate-y-1'
						: 'text-muted-foreground hover:bg-muted hover:text-foreground'
				)}
				aria-current={active ? 'page' : undefined}
			>
				<tab.icon />
				<span>{tab.label}</span>
			</a>
		{/each}
	</div>
</nav>
