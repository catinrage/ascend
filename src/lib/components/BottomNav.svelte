<script lang="ts">
	import { page } from '$app/state';

	const tabs = [
		{ href: '/today', label: 'Today' },
		{ href: '/train', label: 'Train' },
		{ href: '/progress', label: 'Progress' },
		{ href: '/body', label: 'Body' },
		{ href: '/more', label: 'More' }
	];

	const current = $derived(page.url.pathname);
</script>

<nav
	aria-label="Main"
	class="fixed inset-x-0 bottom-0 border-t border-zinc-800 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
>
	<div class="grid grid-cols-5">
		{#each tabs as tab}
			{@const active = current === tab.href || (tab.href === '/today' && current === '/')}
			<a
				href={tab.href}
				class="flex flex-col items-center gap-1 py-3 text-xs font-semibold {active
					? 'text-emerald-400'
					: 'text-zinc-400'}"
				aria-current={active ? 'page' : undefined}
			>
				<span class="text-base leading-none" aria-hidden="true">
					{#if tab.label === 'Today'}◉
					{:else if tab.label === 'Train'}▲
					{:else if tab.label === 'Progress'}⬣
					{:else if tab.label === 'Body'}●
					{:else}☰
					{/if}
				</span>
				{tab.label}
			</a>
		{/each}
	</div>
</nav>
