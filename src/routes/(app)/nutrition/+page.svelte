<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { addNutrition, getTodayNutritionData } from '$lib/features/nutrition/nutrition.remote';
	const entries = $derived(await getTodayNutritionData());
	let name = $state('');
	let calories = $state('');
	let protein = $state('');
	let carbs = $state('');
	let fat = $state('');
	let saving = $state(false);
	let message = $state('');
	async function save() {
		message = '';
		const data = {
			name,
			calories: Number(calories),
			proteinG: Number(protein || 0),
			carbsG: Number(carbs || 0),
			fatG: Number(fat || 0)
		};
		if (!name.trim() || !Number.isInteger(data.calories) || data.calories < 0) {
			message = 'Enter a meal name and calories.';
			return;
		}
		saving = true;
		try {
			await addNutrition(data);
			name = '';
			calories = '';
			protein = '';
			carbs = '';
			fat = '';
			await invalidateAll();
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not log food.';
		} finally {
			saving = false;
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex flex-col gap-1">
			<h1 class="text-3xl font-semibold tracking-tight">Nutrition</h1>
			<p class="text-muted-foreground text-sm">Log what you ate today.</p>
		</header>
		<Card.Root
			><Card.Header><Card.Title>Quick entry</Card.Title></Card.Header><Card.Content
				><Field.FieldGroup
					><Field.Field
						><Field.FieldLabel for="meal">Meal or food</Field.FieldLabel><Input
							id="meal"
							bind:value={name}
							placeholder="e.g. Chicken rice bowl"
						/></Field.Field
					><Field.Field
						><Field.FieldLabel for="calories">Calories</Field.FieldLabel><Input
							id="calories"
							bind:value={calories}
							inputmode="numeric"
							type="number"
						/></Field.Field
					>
					<div class="grid grid-cols-3 gap-3">
						<Field.Field
							><Field.FieldLabel for="protein">Protein g</Field.FieldLabel><Input
								id="protein"
								bind:value={protein}
								inputmode="decimal"
								type="number"
							/></Field.Field
						><Field.Field
							><Field.FieldLabel for="carbs">Carbs g</Field.FieldLabel><Input
								id="carbs"
								bind:value={carbs}
								inputmode="decimal"
								type="number"
							/></Field.Field
						><Field.Field
							><Field.FieldLabel for="fat">Fat g</Field.FieldLabel><Input
								id="fat"
								bind:value={fat}
								inputmode="decimal"
								type="number"
							/></Field.Field
						>
					</div>
					<Field.Field
						><Button class="w-full" disabled={saving} onclick={save}
							>{#if saving}<Spinner data-icon="inline-start" />{/if}{saving
								? 'Saving…'
								: 'Log food'}</Button
						></Field.Field
					></Field.FieldGroup
				>{#if message}<p class="text-destructive mt-3 text-sm">{message}</p>{/if}</Card.Content
			></Card.Root
		><Card.Root
			><Card.Header
				><Card.Title>Today’s log</Card.Title><Card.Description
					>{entries.length} entries</Card.Description
				></Card.Header
			><Card.Content class="p-0"
				><ul class="divide-border divide-y">
					{#each entries as entry}<li class="flex justify-between gap-4 px-6 py-4 text-sm">
							<span>{entry.meal ?? 'Food'}</span><span class="text-muted-foreground tabular-nums"
								>{entry.calories} kcal · {(entry.proteinX10 / 10).toFixed(0)}g protein</span
							>
						</li>{:else}<li class="text-muted-foreground px-6 py-5 text-sm">
							Nothing logged yet.
						</li>{/each}
				</ul></Card.Content
			></Card.Root
		>
	</main>
	{#snippet pending()}<div class="text-muted-foreground p-4 text-sm">
			Loading nutrition…
		</div>{/snippet}
</svelte:boundary>
