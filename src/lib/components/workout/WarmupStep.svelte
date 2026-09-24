<script lang="ts">
	import FlameIcon from '@lucide/svelte/icons/flame';
	import PlayIcon from '@lucide/svelte/icons/play';
	import CheckIcon from '@lucide/svelte/icons/check';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Spinner } from '$lib/components/ui/spinner';
	import { formatClock } from '$lib/domain/timer';

	const SUGGESTED_MINUTES = '5–10';
	const IDEAS = [
		'Easy cardio: bike, rower or brisk walk',
		'Dynamic mobility for the joints you train today',
		'One or two light sets of your first exercise'
	];

	let {
		startedAt,
		now,
		busy,
		onStart,
		onFinish,
		onSkip,
		onCancel
	}: {
		/** When the warm-up timer started; null until it does. */
		startedAt: number | null;
		now: number;
		busy: boolean;
		onStart: () => void;
		onFinish: () => void;
		onSkip: () => void;
		/** Throws the workout away, for one started by accident. */
		onCancel: () => void;
	} = $props();

	const elapsed = $derived(startedAt === null ? 0 : Math.max(0, now - startedAt));
</script>

<Card.Root class="border-primary/40">
	<Card.Header>
		<div class="flex items-center gap-3">
			<span
				class="bg-primary/15 text-primary flex size-10 items-center justify-center rounded-xl"
				aria-hidden="true"><FlameIcon /></span
			>
			<div class="flex flex-col gap-0.5">
				<Card.Title class="text-lg">Warm up first</Card.Title>
				<Card.Description
					>{SUGGESTED_MINUTES} minutes gets you ready to lift safely.</Card.Description
				>
			</div>
		</div>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#if startedAt === null}
			<ul class="text-muted-foreground flex flex-col gap-1.5 text-sm">
				{#each IDEAS as idea (idea)}
					<li class="flex gap-2"><span class="text-primary">•</span>{idea}</li>
				{/each}
			</ul>
		{:else}
			<div class="flex flex-col items-center gap-1 py-2" aria-live="off">
				<span class="text-muted-foreground text-xs tracking-wider uppercase">Warming up</span>
				<span class="text-5xl font-semibold tabular-nums">{formatClock(elapsed)}</span>
			</div>
		{/if}
	</Card.Content>
	<Card.Footer class="flex flex-col gap-2">
		{#if startedAt === null}
			<Button class="w-full" disabled={busy} onclick={onStart}>
				{#if busy}<Spinner data-icon="inline-start" />{:else}<PlayIcon
						data-icon="inline-start"
					/>{/if}Start warm-up timer
			</Button>
			<Button class="w-full" variant="ghost" disabled={busy} onclick={onSkip}>Skip warm-up</Button>
			<Button
				variant="link"
				size="sm"
				class="text-muted-foreground"
				disabled={busy}
				onclick={onCancel}>Started by accident? Cancel workout</Button
			>
		{:else}
			<Button class="w-full" disabled={busy} onclick={onFinish}>
				{#if busy}<Spinner data-icon="inline-start" />{:else}<CheckIcon
						data-icon="inline-start"
					/>{/if}Warm-up done · choose an exercise
			</Button>
		{/if}
	</Card.Footer>
</Card.Root>
