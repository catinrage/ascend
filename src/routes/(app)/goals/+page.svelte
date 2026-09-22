<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { addGoal, getGoals } from '$lib/features/goals/goals.remote';
	const goals = $derived(await getGoals());
	let name = $state('');
	let target = $state('');
	let saving = $state(false);
	let message = $state('');
	async function save() {
		const targetValue = Math.round(Number(target) * 1000);
		if (!name.trim() || !Number.isFinite(targetValue) || targetValue < 1) {
			message = 'Enter a goal and target weight.';
			return;
		}
		saving = true;
		try {
			await addGoal({ name, targetValue, unit: 'kg' });
			name = '';
			target = '';
			await invalidateAll();
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not save goal.';
		} finally {
			saving = false;
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header>
			<h1 class="text-3xl font-semibold tracking-tight">Goals</h1>
			<p class="text-muted-foreground text-sm">Keep the destination visible.</p>
		</header>
		<Card.Root
			><Card.Header><Card.Title>Bodyweight goal</Card.Title></Card.Header><Card.Content
				><Field.FieldGroup
					><Field.Field
						><Field.FieldLabel for="goal-name">Name</Field.FieldLabel><Input
							id="goal-name"
							bind:value={name}
							placeholder="e.g. Lean bulk target"
						/></Field.Field
					><Field.Field
						><Field.FieldLabel for="goal-target">Target kg</Field.FieldLabel><Input
							id="goal-target"
							bind:value={target}
							inputmode="decimal"
							type="number"
						/></Field.Field
					><Field.Field
						><Button class="w-full" disabled={saving} onclick={save}
							>{#if saving}<Spinner data-icon="inline-start" />{/if}Save goal</Button
						></Field.Field
					></Field.FieldGroup
				>{#if message}<p class="text-destructive mt-3 text-sm">{message}</p>{/if}</Card.Content
			></Card.Root
		><Card.Root
			><Card.Header><Card.Title>Active goals</Card.Title></Card.Header><Card.Content class="p-0"
				><ul class="divide-border divide-y">
					{#each goals as goal}<li class="flex justify-between px-6 py-4">
							<span>{goal.name}</span><span class="text-muted-foreground tabular-nums"
								>{(goal.targetValue / 1000).toFixed(1)} {goal.unit}</span
							>
						</li>{:else}<li class="text-muted-foreground px-6 py-5 text-sm">
							No active goals yet.
						</li>{/each}
				</ul></Card.Content
			></Card.Root
		>
	</main>
	{#snippet pending()}<div class="text-muted-foreground p-4 text-sm">Loading goals…</div>{/snippet}
</svelte:boundary>
