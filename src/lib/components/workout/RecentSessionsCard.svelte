<script lang="ts">
	import TrendingUpIcon from '@lucide/svelte/icons/trending-up';
	import { Button } from '$lib/components/ui/button';
	import type { OverloadCue } from '$lib/domain/overload-cue';
	import { cn } from '$lib/utils';

	let {
		cue,
		currentWorkingIndex,
		canApplyTry,
		overloadApplied,
		onToggleOverload
	}: {
		cue: OverloadCue;
		currentWorkingIndex: number;
		canApplyTry: boolean;
		overloadApplied: boolean;
		onToggleOverload: () => void;
	} = $props();
</script>

<section
	aria-label="Recent sessions and overload guidance"
	class={cn(
		'flex flex-col gap-3 rounded-2xl border p-3.5',
		cue.tone === 'overload' ? 'border-highlight/35 bg-highlight/[0.04]' : 'border-border bg-card/60'
	)}
>
	<div class="flex flex-col gap-1.5">
		<div class="flex items-center justify-between gap-2">
			<span
				class={cn(
					'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
					cue.tone === 'overload'
						? 'bg-highlight/15 text-highlight'
						: cue.tone === 'build'
							? 'bg-primary/15 text-primary'
							: 'bg-muted text-muted-foreground'
				)}
			>
				<TrendingUpIcon class="size-3.5" />
				{cue.badge}
			</span>

			{#if canApplyTry && cue.trySet}
				<Button
					type="button"
					size="sm"
					variant={overloadApplied ? 'default' : 'outline'}
					class="h-7 rounded-full px-2.5 text-xs tabular-nums"
					onclick={onToggleOverload}
				>
					{overloadApplied ? `${cue.trySet.label} ✓` : cue.trySet.label}
				</Button>
			{/if}
		</div>
		<p class="text-muted-foreground text-xs leading-relaxed">{cue.summary}</p>
	</div>

	<div class="border-border/60 flex flex-col gap-2 border-t pt-2.5">
		{#each cue.sessions as session (session.sessionId)}
			<div class="flex items-start gap-2.5">
				<div class="w-19 shrink-0 pt-0.5">
					<p class="text-xs leading-tight font-medium">{session.dateLabel}</p>
					<p class="text-muted-foreground truncate text-[11px] leading-tight">
						{session.workoutName}
					</p>
				</div>
				<div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
					{#each session.sets as pill (pill.index)}
						<span
							class={cn(
								'inline-flex items-center rounded-lg px-2 py-0.5 text-xs tabular-nums',
								pill.index === currentWorkingIndex
									? 'bg-primary/15 text-foreground ring-primary/40 font-semibold ring-1'
									: 'bg-muted/60 text-foreground/90 font-medium'
							)}
						>
							{pill.label}{#if pill.rirLabel}<span class="text-muted-foreground ml-1 text-[10px]"
									>· {pill.rirLabel}</span
								>{/if}
						</span>
					{/each}
					{#if session.warmupCount > 0}
						<span class="text-muted-foreground text-[11px] tabular-nums">
							+{session.warmupCount}W
						</span>
					{/if}
				</div>
			</div>
		{/each}
	</div>
</section>
