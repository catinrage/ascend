<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { cn } from '$lib/utils';

	let {
		icon: Icon,
		label,
		description,
		href,
		value,
		labelFor,
		tone = 'default',
		control,
		below
	}: {
		icon?: Component;
		label: string;
		description?: string;
		href?: string;
		value?: string;
		/** Id of the control this row labels, so tapping the label focuses or toggles it. */
		labelFor?: string;
		tone?: 'default' | 'primary';
		control?: Snippet;
		below?: Snippet;
	} = $props();
</script>

{#snippet body()}
	{#if Icon}
		<span
			class={cn(
				'flex size-9 shrink-0 items-center justify-center rounded-xl',
				tone === 'primary' ? 'bg-primary/15 text-primary' : 'bg-muted text-foreground'
			)}
			aria-hidden="true"
		>
			<Icon class="size-[18px]" />
		</span>
	{/if}
	<span class="flex min-w-0 flex-1 flex-col gap-0.5">
		{#if labelFor}
			<label for={labelFor} class="text-sm font-medium">{label}</label>
		{:else}
			<span class="text-sm font-medium">{label}</span>
		{/if}
		{#if description}<span class="text-muted-foreground text-xs">{description}</span>{/if}
	</span>
	{#if value}<span class="text-muted-foreground shrink-0 text-sm tabular-nums">{value}</span>{/if}
	{@render control?.()}
	{#if href}<ChevronRightIcon
			class="text-muted-foreground size-4 shrink-0"
			aria-hidden="true"
		/>{/if}
{/snippet}

{#if href}
	<a
		{href}
		class="hover:bg-muted/50 focus-visible:bg-muted/60 active:bg-muted/70 flex min-h-16 items-center gap-3 px-4 py-3 transition-colors outline-none"
	>
		{@render body()}
	</a>
{:else}
	<div class="flex flex-col gap-3 px-4 py-3">
		<div class="flex min-h-10 items-center gap-3">{@render body()}</div>
		{@render below?.()}
	</div>
{/if}
