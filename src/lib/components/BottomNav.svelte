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

	const morePaths = [
		'/more',
		'/assistant',
		'/exercises',
		'/equipment',
		'/nutrition',
		'/goals',
		'/habits',
		'/calendar',
		'/timers',
		'/settings'
	];
	const current = $derived(page.url.pathname);
	const activeIndex = $derived(tabs.findIndex((tab) => isActive(tab.href)));

	function isActive(href: string): boolean {
		if (href === '/today') return current === '/' || current === href;
		if (href === '/more') {
			return morePaths.some((path) => current.startsWith(path));
		}
		return current.startsWith(href);
	}
</script>

<!-- The ::after strip extends the bar below the screen so toolbar resizes and overscroll never expose content. -->
<nav
	aria-label="Main navigation"
	class="border-border/70 bg-background after:bg-background fixed inset-x-0 bottom-0 z-50 border-t pb-[env(safe-area-inset-bottom)] after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-32"
>
	<div class="relative mx-auto grid w-full max-w-md grid-cols-5 px-2">
		<span
			aria-hidden="true"
			class={cn(
				'pointer-events-none absolute inset-y-2 left-2 w-[calc((100%-1rem)/5)] transition-[translate,opacity] duration-300 ease-out motion-reduce:transition-none',
				activeIndex < 0 && 'opacity-0'
			)}
			style:translate={`${Math.max(activeIndex, 0) * 100}% 0`}
		>
			<span class="bg-primary/12 absolute inset-x-2 inset-y-0 rounded-xl"></span>
		</span>
		{#each tabs as tab, index (tab.href)}
			{@const active = index === activeIndex}
			<a
				href={tab.href}
				class={cn(
					'focus-visible:ring-ring relative flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset',
					active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
				)}
				aria-current={active ? 'page' : undefined}
			>
				<tab.icon />
				<span>{tab.label}</span>
			</a>
		{/each}
	</div>
</nav>
