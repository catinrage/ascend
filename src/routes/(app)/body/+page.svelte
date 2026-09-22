<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import {
		getBodyOverviewData,
		getWeightHistoryData,
		logWeight
	} from '$lib/features/body/body.remote';

	const overview = $derived(await getBodyOverviewData());
	const history = $derived(await getWeightHistoryData());

	let weightKg = $state('');
	let saving = $state(false);
	let message = $state('');

	async function save() {
		message = '';
		const n = Number(weightKg.replace(',', '.'));
		if (!Number.isFinite(n) || n <= 0 || n > 500) {
			message = 'Enter a valid weight in kg';
			return;
		}
		saving = true;
		try {
			await logWeight({ weightG: Math.round(n * 1000) });
			weightKg = '';
			message = 'Saved';
		} catch (e) {
			message = e instanceof Error ? e.message : 'Save failed';
		} finally {
			saving = false;
		}
	}
</script>

<svelte:boundary>
	<div class="flex flex-col gap-4 p-4">
		<h1 class="text-xl font-bold">Body</h1>

		<Card.Root>
			<Card.Header><Card.Title>Weight</Card.Title></Card.Header>
			<Card.Content class="flex flex-col gap-4">
				{#if overview.latest}
					<p class="text-3xl font-bold tabular-nums">
						{(overview.latest.weightG / 1000).toFixed(1)} kg
					</p>
					{#if overview.avg7}
						<p class="text-muted-foreground text-sm">
							7-day avg {(overview.avg7 / 1000).toFixed(1)} kg
						</p>
					{/if}
				{:else}
					<p class="text-muted-foreground text-sm">No weigh-ins yet.</p>
				{/if}
				<Field.FieldGroup>
					<Field.Field>
						<Field.FieldLabel for="weight">New weigh-in (kg)</Field.FieldLabel>
						<Input
							id="weight"
							bind:value={weightKg}
							inputmode="decimal"
							placeholder="82.4"
							type="number"
						/>
					</Field.Field>
				</Field.FieldGroup>
				<Button class="w-full" disabled={saving || !weightKg} onclick={save}>
					{#if saving}<Spinner data-icon="inline-start" />{/if}
					{saving ? 'Saving…' : 'Log bodyweight'}
				</Button>
				{#if message}<p class="text-muted-foreground text-sm">{message}</p>{/if}
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header>
				<Card.Title>History</Card.Title>
				<Card.Description>{history.length} entries</Card.Description>
			</Card.Header>
			<Card.Content>
				<ul class="flex flex-col gap-2">
					{#each history.slice(0, 20) as h}
						<li class="flex justify-between text-sm tabular-nums">
							<span>{(h.weightG / 1000).toFixed(1)} kg</span>
							<span class="text-muted-foreground"
								>{new Date(h.measuredAt).toLocaleDateString()}</span
							>
						</li>
					{:else}
						<li class="text-muted-foreground text-sm">Nothing logged yet.</li>
					{/each}
				</ul>
			</Card.Content>
		</Card.Root>
	</div>

	{#snippet pending()}
		<div class="text-muted-foreground p-4 text-sm">Loading body…</div>
	{/snippet}
</svelte:boundary>
