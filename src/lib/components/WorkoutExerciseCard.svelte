<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';

	let {
		exercise,
		onLog,
		onRest
	}: {
		exercise: {
			id: string;
			name: string;
			restSeconds: number | null;
			sets: { id: string; position: number; reps: number | null; displayWeightG: number | null }[];
		};
		onLog: (input: {
			sessionExerciseId: string;
			reps: number;
			displayWeightG: number;
		}) => Promise<void>;
		onRest: (seconds: number) => void;
	} = $props();
	let reps = $state('');
	let weightKg = $state('');
	let saving = $state(false);
	let message = $state('');

	async function save() {
		message = '';
		const parsedReps = Number(reps);
		const displayWeightG = Math.round(Number(weightKg.replace(',', '.')) * 1000);
		if (
			!Number.isInteger(parsedReps) ||
			parsedReps < 1 ||
			!Number.isFinite(displayWeightG) ||
			displayWeightG < 0
		) {
			message = 'Enter valid reps and weight.';
			return;
		}
		saving = true;
		try {
			await onLog({ sessionExerciseId: exercise.id, reps: parsedReps, displayWeightG });
			onRest(exercise.restSeconds ?? 90);
			reps = '';
			weightKg = '';
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not save set.';
		} finally {
			saving = false;
		}
	}
</script>

<Card.Root size="sm">
	<Card.Header>
		<div class="flex items-center gap-3">
			<div
				class="bg-secondary text-secondary-foreground flex size-9 items-center justify-center rounded-xl"
			>
				<DumbbellIcon />
			</div>
			<Card.Title class="text-base">{exercise.name}</Card.Title>
		</div>
		<Card.Description>{exercise.sets.length} completed sets</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-3">
		{#if exercise.sets.length}<div
				class="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs"
			>
				{#each exercise.sets as set}<span
						>Set {set.position + 1}: {set.reps} reps · {((set.displayWeightG ?? 0) / 1000).toFixed(
							1
						)} kg</span
					>{/each}
			</div>{/if}
		<Field.FieldGroup class="grid grid-cols-2 gap-3"
			><Field.Field
				><Field.FieldLabel for={`${exercise.id}-reps`}>Reps</Field.FieldLabel><Input
					id={`${exercise.id}-reps`}
					bind:value={reps}
					inputmode="numeric"
					min="1"
					type="number"
				/></Field.Field
			><Field.Field
				><Field.FieldLabel for={`${exercise.id}-weight`}>Weight kg</Field.FieldLabel><Input
					id={`${exercise.id}-weight`}
					bind:value={weightKg}
					inputmode="decimal"
					min="0"
					type="number"
				/></Field.Field
			></Field.FieldGroup
		>
		<Button class="w-full" disabled={saving} onclick={save}
			>{#if saving}<Spinner data-icon="inline-start" />{/if}<CheckIcon
				data-icon="inline-start"
			/>Log set</Button
		>
		{#if message}<p class="text-destructive text-sm">{message}</p>{/if}
	</Card.Content>
</Card.Root>
