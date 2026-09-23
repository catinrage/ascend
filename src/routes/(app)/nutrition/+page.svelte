<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import TargetIcon from '@lucide/svelte/icons/target';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Progress } from '$lib/components/ui/progress';
	import { Spinner } from '$lib/components/ui/spinner';
	import {
		addFood,
		addFoodServing,
		addNutrition,
		addSavedMeal,
		addSavedMealToDay,
		getFoodsData,
		getNutritionHistoryData,
		getNutritionOverviewData,
		getSavedMealsData,
		saveNutritionTarget
	} from '$lib/features/nutrition/nutrition.remote';
	const overview = $derived(await getNutritionOverviewData());
	const entries = $derived(overview.entries);
	const foods = $derived(await getFoodsData());
	const savedMeals = $derived(await getSavedMealsData());
	const nutritionHistory = $derived(await getNutritionHistoryData());
	const targetBars = $derived.by(() => {
		if (!overview.target) return [];
		return [
			{
				label: 'Calories',
				current: overview.totals.calories,
				target: overview.target.calories ?? 0,
				unit: 'kcal'
			},
			{
				label: 'Protein',
				current: overview.totals.proteinX10 / 10,
				target: (overview.target.proteinX10 ?? 0) / 10,
				unit: 'g'
			},
			{
				label: 'Carbs',
				current: overview.totals.carbsX10 / 10,
				target: (overview.target.carbsX10 ?? 0) / 10,
				unit: 'g'
			},
			{
				label: 'Fat',
				current: overview.totals.fatX10 / 10,
				target: (overview.target.fatX10 ?? 0) / 10,
				unit: 'g'
			}
		].filter((item) => item.target > 0);
	});
	let name = $state('');
	let calories = $state('');
	let protein = $state('');
	let carbs = $state('');
	let fat = $state('');
	let saving = $state(false);
	let message = $state('');
	let targetCalories = $state('');
	let targetProtein = $state('');
	let targetCarbs = $state('');
	let targetFat = $state('');
	let targetSaving = $state(false);
	let targetMessage = $state('');
	let initializedTargetId = $state<string | null>(null);
	let foodName = $state('');
	let foodBrand = $state('');
	let foodServing = $state('per 100 g');
	let foodCalories = $state('');
	let foodProtein = $state('');
	let foodCarbs = $state('');
	let foodFat = $state('');
	let foodSaving = $state(false);
	let foodMessage = $state('');
	let selectedFoodId = $state('');
	let servingGrams = $state('100');
	let servingMeal = $state('Meal');
	let servingSaving = $state(false);
	let savedMealName = $state('');
	let savedMealItems = $state<{ foodId: string; amountG: number }[]>([]);
	let savedMealSaving = $state(false);
	let savedMealMessage = $state('');
	let savedMealLogId = $state('');

	$effect(() => {
		if (!overview.target || overview.target.id === initializedTargetId) return;
		targetCalories = String(overview.target.calories ?? '');
		targetProtein = String((overview.target.proteinX10 ?? 0) / 10);
		targetCarbs = String((overview.target.carbsX10 ?? 0) / 10);
		targetFat = String((overview.target.fatX10 ?? 0) / 10);
		initializedTargetId = overview.target.id;
	});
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

	async function saveTarget() {
		targetMessage = '';
		const data = {
			calories: Number(targetCalories),
			proteinG: Number(targetProtein),
			carbsG: Number(targetCarbs),
			fatG: Number(targetFat)
		};
		if (
			!Number.isInteger(data.calories) ||
			data.calories < 1 ||
			[data.proteinG, data.carbsG, data.fatG].some((value) => !Number.isFinite(value) || value < 0)
		) {
			targetMessage = 'Enter valid daily calorie and macro targets.';
			return;
		}
		targetSaving = true;
		try {
			await saveNutritionTarget(data);
			targetMessage = 'Daily targets updated.';
			await invalidateAll();
		} catch (error) {
			targetMessage = error instanceof Error ? error.message : 'Could not save targets.';
		} finally {
			targetSaving = false;
		}
	}

	async function saveFood() {
		const data = {
			kcalPer100g: Number(foodCalories),
			proteinPer100g: Number(foodProtein || 0),
			carbsPer100g: Number(foodCarbs || 0),
			fatPer100g: Number(foodFat || 0)
		};
		if (!foodName.trim() || !Number.isInteger(data.kcalPer100g) || data.kcalPer100g < 0) {
			foodMessage = 'Enter a food name and calories per 100 g.';
			return;
		}
		foodSaving = true;
		foodMessage = '';
		try {
			await addFood({
				name: foodName,
				brand: foodBrand.trim() || null,
				servingDescription: foodServing.trim() || null,
				...data
			});
			foodName = '';
			foodBrand = '';
			foodCalories = '';
			foodProtein = '';
			foodCarbs = '';
			foodFat = '';
			foodMessage = 'Food saved to your library.';
			await invalidateAll();
		} catch (error) {
			foodMessage = error instanceof Error ? error.message : 'Could not save food.';
		} finally {
			foodSaving = false;
		}
	}

	async function logServing() {
		const amountG = Number(servingGrams);
		if (!selectedFoodId || !Number.isInteger(amountG) || amountG < 1 || !servingMeal.trim()) {
			foodMessage = 'Choose a food, grams, and meal label.';
			return;
		}
		servingSaving = true;
		try {
			await addFoodServing({ foodId: selectedFoodId, amountG, meal: servingMeal });
			foodMessage = 'Serving logged.';
			await invalidateAll();
		} catch (error) {
			foodMessage = error instanceof Error ? error.message : 'Could not log serving.';
		} finally {
			servingSaving = false;
		}
	}

	function addMealItem() {
		const amountG = Number(servingGrams);
		if (!selectedFoodId || !Number.isInteger(amountG) || amountG < 1) {
			savedMealMessage = 'Choose a food and amount first.';
			return;
		}
		savedMealItems = [...savedMealItems, { foodId: selectedFoodId, amountG }];
		savedMealMessage = '';
	}

	async function saveMeal() {
		if (!savedMealName.trim() || savedMealItems.length === 0) {
			savedMealMessage = 'Name the meal and add at least one food.';
			return;
		}
		savedMealSaving = true;
		try {
			await addSavedMeal({ name: savedMealName, items: savedMealItems });
			savedMealName = '';
			savedMealItems = [];
			savedMealMessage = 'Meal saved.';
			await invalidateAll();
		} catch (error) {
			savedMealMessage = error instanceof Error ? error.message : 'Could not save meal.';
		} finally {
			savedMealSaving = false;
		}
	}

	async function logSavedMeal(id: string, mealName: string) {
		savedMealLogId = id;
		try {
			await addSavedMealToDay({ id, meal: mealName });
			await invalidateAll();
		} finally {
			savedMealLogId = '';
		}
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<header class="flex flex-col gap-1">
			<Badge variant="outline">NUTRITION</Badge>
			<h1 class="text-3xl font-semibold tracking-tight">Nutrition</h1>
			<p class="text-muted-foreground text-sm">Log what you ate today.</p>
		</header>
		<Card.Root>
			<Card.Header>
				<div class="flex items-center gap-2">
					<TargetIcon /><Card.Title>Today’s target</Card.Title>
				</div>
				<Card.Description
					>{overview.totals.calories} of {overview.target?.calories ?? '—'} kcal · {(
						overview.totals.proteinX10 / 10
					).toFixed(0)} of {overview.target?.proteinX10 != null
						? (overview.target.proteinX10 / 10).toFixed(0)
						: '—'}g protein</Card.Description
				>
			</Card.Header>
			<Card.Content>
				{#if targetBars.length}
					<div class="mb-5 flex flex-col gap-3">
						{#each targetBars as item}
							<div class="flex flex-col gap-1.5">
								<div class="flex justify-between gap-2 text-xs">
									<span class="font-medium">{item.label}</span><span
										class="text-muted-foreground tabular-nums"
										>{Math.round(item.current)} / {Math.round(item.target)} {item.unit}</span
									>
								</div>
								<Progress
									value={Math.min(100, Math.round((item.current / item.target) * 100))}
									aria-label={`${item.label} target progress`}
								/>
							</div>
						{/each}
					</div>
				{/if}
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="target-calories">Daily calories</Field.FieldLabel>
						<Input
							id="target-calories"
							bind:value={targetCalories}
							inputmode="numeric"
							min="1"
							type="number"
						/>
					</Field.Field>
					<div class="grid grid-cols-3 gap-3">
						<Field.Field
							><Field.FieldLabel for="target-protein">Protein g</Field.FieldLabel><Input
								id="target-protein"
								bind:value={targetProtein}
								inputmode="decimal"
								min="0"
								type="number"
							/></Field.Field
						>
						<Field.Field
							><Field.FieldLabel for="target-carbs">Carbs g</Field.FieldLabel><Input
								id="target-carbs"
								bind:value={targetCarbs}
								inputmode="decimal"
								min="0"
								type="number"
							/></Field.Field
						>
						<Field.Field
							><Field.FieldLabel for="target-fat">Fat g</Field.FieldLabel><Input
								id="target-fat"
								bind:value={targetFat}
								inputmode="decimal"
								min="0"
								type="number"
							/></Field.Field
						>
					</div>
					<Field.Field>
						<Button class="w-full" variant="outline" disabled={targetSaving} onclick={saveTarget}
							>{#if targetSaving}<Spinner data-icon="inline-start" />{/if}{targetSaving
								? 'Saving…'
								: 'Save daily target'}</Button
						>
					</Field.Field>
				</Field.FieldGroup>
				{#if targetMessage}<p class="text-muted-foreground mt-3 text-sm">{targetMessage}</p>{/if}
			</Card.Content>
		</Card.Root>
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
		>
		<Card.Root>
			<Card.Header>
				<Card.Title>Food library</Card.Title>
				<Card.Description
					>Save nutrition once, then log precise servings by weight.</Card.Description
				>
			</Card.Header>
			<Card.Content>
				<Field.FieldGroup>
					<Field.FieldGroup class="grid grid-cols-2 gap-3">
						<Field.Field>
							<Field.FieldLabel for="food-name">Food</Field.FieldLabel>
							<Input id="food-name" bind:value={foodName} placeholder="Greek yogurt" />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="food-brand">Brand</Field.FieldLabel>
							<Input id="food-brand" bind:value={foodBrand} placeholder="Optional" />
						</Field.Field>
					</Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="food-serving">Serving description</Field.FieldLabel>
						<Input id="food-serving" bind:value={foodServing} placeholder="e.g. one 170 g cup" />
					</Field.Field>
					<Field.FieldGroup class="grid grid-cols-4 gap-2">
						<Field.Field>
							<Field.FieldLabel for="food-kcal">kcal</Field.FieldLabel>
							<Input id="food-kcal" bind:value={foodCalories} min="0" type="number" />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="food-protein">Protein</Field.FieldLabel>
							<Input id="food-protein" bind:value={foodProtein} min="0" type="number" />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="food-carbs">Carbs</Field.FieldLabel>
							<Input id="food-carbs" bind:value={foodCarbs} min="0" type="number" />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="food-fat">Fat</Field.FieldLabel>
							<Input id="food-fat" bind:value={foodFat} min="0" type="number" />
						</Field.Field>
					</Field.FieldGroup>
					<p class="text-muted-foreground text-xs">All values above are per 100 g.</p>
					<Button variant="outline" disabled={foodSaving} onclick={saveFood}>
						{#if foodSaving}<Spinner data-icon="inline-start" />{:else}<PlusIcon
								data-icon="inline-start"
							/>{/if}Save food
					</Button>
					<div class="border-border my-1 border-t"></div>
					<Field.Field>
						<Field.FieldLabel for="serving-food">Log from library</Field.FieldLabel>
						<AppSelect
							id="serving-food"
							bind:value={selectedFoodId}
							options={[
								{ value: '', label: 'Choose food' },
								...foods.map((food) => ({
									value: food.id,
									label: `${food.name}${food.brand ? ` · ${food.brand}` : ''}`
								}))
							]}
						/>
					</Field.Field>
					<Field.FieldGroup class="grid grid-cols-2 gap-3">
						<Field.Field>
							<Field.FieldLabel for="serving-grams">Grams</Field.FieldLabel>
							<Input id="serving-grams" bind:value={servingGrams} min="1" type="number" />
						</Field.Field>
						<Field.Field>
							<Field.FieldLabel for="serving-meal">Meal label</Field.FieldLabel>
							<Input id="serving-meal" bind:value={servingMeal} />
						</Field.Field>
					</Field.FieldGroup>
					<Button disabled={servingSaving || foods.length === 0} onclick={logServing}>
						{#if servingSaving}<Spinner data-icon="inline-start" />{/if}Log serving
					</Button>
					{#if foodMessage}<p class="text-muted-foreground text-sm">{foodMessage}</p>{/if}
				</Field.FieldGroup>
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title>Saved meals</Card.Title>
				<Card.Description>Bundle common food servings for one-tap logging.</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				<Field.Field>
					<Field.FieldLabel for="saved-meal-name">Meal name</Field.FieldLabel>
					<Input id="saved-meal-name" bind:value={savedMealName} placeholder="Breakfast bowl" />
				</Field.Field>
				<Button variant="outline" disabled={!selectedFoodId} onclick={addMealItem}>
					<PlusIcon data-icon="inline-start" />Add selected food · {servingGrams || 0} g
				</Button>
				{#if savedMealItems.length}
					<div class="bg-muted/40 flex flex-col gap-2 rounded-xl p-3">
						{#each savedMealItems as item, index}
							<div class="flex items-center justify-between gap-3 text-sm">
								<span
									>{foods.find((food) => food.id === item.foodId)?.name ?? 'Food'} · {item.amountG} g</span
								>
								<Button
									variant="ghost"
									size="icon-xs"
									aria-label="Remove meal item"
									onclick={() => (savedMealItems = savedMealItems.filter((_, i) => i !== index))}
									><TrashIcon /></Button
								>
							</div>
						{/each}
					</div>
				{/if}
				<Button disabled={savedMealSaving || savedMealItems.length === 0} onclick={saveMeal}>
					{#if savedMealSaving}<Spinner data-icon="inline-start" />{/if}Save meal
				</Button>
				{#if savedMealMessage}<p class="text-muted-foreground text-sm">{savedMealMessage}</p>{/if}
				<div class="flex flex-col gap-2">
					{#each savedMeals as meal}
						<div
							class="border-border flex items-center justify-between gap-3 rounded-xl border p-3"
						>
							<div>
								<p class="font-medium">{meal.name}</p>
								<p class="text-muted-foreground text-xs">{meal.items.length} foods</p>
							</div>
							<Button
								size="sm"
								disabled={savedMealLogId === meal.id}
								onclick={() => logSavedMeal(meal.id, meal.name)}
								>{#if savedMealLogId === meal.id}<Spinner data-icon="inline-start" />{/if}Log meal</Button
							>
						</div>
					{/each}
				</div>
			</Card.Content>
		</Card.Root>

		<Card.Root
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
		{#if nutritionHistory.length}
			<Card.Root>
				<Card.Header>
					<Card.Title>Daily history</Card.Title>
					<Card.Description>Recent calorie and macro totals</Card.Description>
				</Card.Header>
				<Card.Content class="flex flex-col gap-2">
					{#each nutritionHistory as day}
						<div class="flex items-center justify-between gap-3 text-sm">
							<span
								>{new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, {
									month: 'short',
									day: 'numeric'
								})}</span
							>
							<span class="text-muted-foreground text-right tabular-nums"
								>{day.calories} kcal · {(day.proteinX10 / 10).toFixed(0)}g P · {(
									day.carbsX10 / 10
								).toFixed(0)}g C · {(day.fatX10 / 10).toFixed(0)}g F</span
							>
						</div>
					{/each}
				</Card.Content>
			</Card.Root>
		{/if}
	</main>
	{#snippet pending()}<AppLoading label="Loading nutrition" />{/snippet}
</svelte:boundary>
