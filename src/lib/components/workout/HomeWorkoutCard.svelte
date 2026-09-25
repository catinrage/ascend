<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { goto } from '$app/navigation';
	import HouseIcon from '@lucide/svelte/icons/house';
	import PlayIcon from '@lucide/svelte/icons/play';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Spinner } from '$lib/components/ui/spinner';
	import { daysAgoLabel } from '$lib/domain/session-name';
	import { startHomeWorkoutSession } from '$lib/features/workouts/workouts.remote';

	let {
		last,
		offDay = false,
		disabled = false
	}: {
		/** The latest finished home workout. */
		last: { id: string; endedAt: number; exerciseNames: string[]; setCount: number } | null;
		/** No gym workout is due today (a rest day, or no plan yet). */
		offDay?: boolean;
		/** Another workout is in progress. */
		disabled?: boolean;
	} = $props();

	const SHOWN_NAMES = 3;
	let starting = $state(false);
	let error = $state('');

	const lastWhen = $derived(last ? daysAgoLabel(last.endedAt, Date.now()) : null);
	// On an off-gym day starting is the main action, until a home workout is done.
	const highlight = $derived(offDay && lastWhen !== 'today');
	const summary = $derived.by(() => {
		if (!last) {
			return 'Off-gym day? Log planks, stretches and anything else you do at home. No plan needed.';
		}
		const more = last.exerciseNames.length - SHOWN_NAMES;
		const names =
			last.exerciseNames.slice(0, SHOWN_NAMES).join(', ') + (more > 0 ? ` +${more} more` : '');
		const sets = `${last.setCount} ${last.setCount === 1 ? 'set' : 'sets'}`;
		return `${lastWhen === 'today' ? 'Done today' : `Last ${lastWhen}`} · ${names} · ${sets}`;
	});

	async function start() {
		starting = true;
		error = '';
		try {
			await startHomeWorkoutSession({});
			await goto('/train/active');
		} catch (cause) {
			error = errorMessage(cause, 'Could not start a home workout.');
		} finally {
			starting = false;
		}
	}
</script>

<Card.Root size="sm" class={highlight ? 'ring-primary/40' : undefined}>
	<Card.Header>
		<div class="flex items-center gap-3">
			<span
				class="bg-secondary text-secondary-foreground flex size-9 shrink-0 items-center justify-center rounded-xl"
				aria-hidden="true"><HouseIcon /></span
			>
			<div class="flex min-w-0 flex-col gap-0.5">
				<Card.Title class="text-base">Home workout</Card.Title>
				<Card.Description>{summary}</Card.Description>
			</div>
		</div>
		{#if last}
			<Card.Action>
				<Button href={`/train/history/${last.id}`} variant="ghost" size="sm">View</Button>
			</Card.Action>
		{/if}
	</Card.Header>
	<Card.Footer class="flex flex-col gap-2">
		<Button
			class="w-full"
			variant={highlight ? 'default' : 'outline'}
			disabled={disabled || starting}
			onclick={start}
		>
			{#if starting}<Spinner data-icon="inline-start" />{:else}<PlayIcon
					data-icon="inline-start"
				/>{/if}Start home workout
		</Button>
		{#if error}<p class="text-destructive text-sm">{error}</p>{/if}
	</Card.Footer>
</Card.Root>
