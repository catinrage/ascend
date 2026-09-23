<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronsUpDownIcon from '@lucide/svelte/icons/chevrons-up-down';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Command from '$lib/components/ui/command';
	import { Switch } from '$lib/components/ui/switch';
	import { formatPrice, isFree, type CatalogModel } from '$lib/ai/catalog';

	const RESULT_LIMIT = 80;

	let {
		id,
		models,
		value = $bindable(''),
		disabled = false
	}: { id: string; models: CatalogModel[]; value?: string; disabled?: boolean } = $props();

	let open = $state(false);
	let query = $state('');
	let toolsOnly = $state(true);

	const selected = $derived(models.find((model) => model.id === value) ?? null);
	const matches = $derived.by(() => {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		return models.filter(
			(model) =>
				(!toolsOnly || model.tools) &&
				words.every((word) => `${model.name} ${model.id}`.toLowerCase().includes(word))
		);
	});
	const visible = $derived(matches.slice(0, RESULT_LIMIT));

	function details(model: CatalogModel) {
		const context = model.context >= 1000 ? `${Math.round(model.context / 1000)}k` : model.context;
		return `$${formatPrice(model.input)} in · $${formatPrice(model.output)} out per 1M · ${context} context`;
	}

	function choose(modelId: string) {
		value = modelId;
		open = false;
		query = '';
	}
</script>

<Button
	{id}
	type="button"
	variant="outline"
	class="h-auto min-h-9 w-full justify-between py-2 text-left font-normal"
	disabled={disabled || models.length === 0}
	aria-haspopup="dialog"
	onclick={() => (open = true)}
>
	<span class="flex min-w-0 flex-col">
		<span class="truncate">
			{selected?.name ??
				(value || (models.length ? 'Choose a model' : 'Load the model list first'))}
		</span>
		<span class="text-muted-foreground truncate text-xs">
			{selected
				? details(selected)
				: value
					? models.length
						? 'Not in the loaded list'
						: 'Load the list to change it'
					: ''}
		</span>
	</span>
	<ChevronsUpDownIcon data-icon="inline-end" class="text-muted-foreground" />
</Button>

<Command.Dialog
	bind:open
	shouldFilter={false}
	title="Choose a model"
	description="Search OpenRouter models by name or provider."
>
	<Command.Input bind:value={query} placeholder={`Search ${models.length} models…`} />
	<label class="border-border flex items-center justify-between gap-3 border-b px-3 py-2 text-xs">
		<span class="text-muted-foreground">Only models that can read your data (tool use)</span>
		<Switch bind:checked={toolsOnly} size="sm" />
	</label>
	<Command.List class="max-h-[60vh]">
		<Command.Empty>No model matches “{query}”.</Command.Empty>
		<Command.Group
			heading={matches.length > visible.length
				? `Top ${visible.length} of ${matches.length} · keep typing to narrow`
				: `${matches.length} models`}
		>
			{#each visible as model (model.id)}
				<Command.Item value={model.id} onSelect={() => choose(model.id)}>
					<span class="flex min-w-0 flex-1 flex-col">
						<span class="flex items-center gap-1.5">
							<span class="truncate">{model.name}</span>
							{#if isFree(model)}<Badge variant="secondary">FREE</Badge>{/if}
							{#if !model.tools}<Badge variant="outline">No tools</Badge>{/if}
						</span>
						<span class="text-muted-foreground truncate text-xs">{model.id}</span>
						<span class="text-muted-foreground truncate text-xs tabular-nums">{details(model)}</span
						>
					</span>
					{#if model.id === value}<CheckIcon class="text-primary" />{/if}
				</Command.Item>
			{/each}
		</Command.Group>
	</Command.List>
</Command.Dialog>
