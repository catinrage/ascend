<script lang="ts">
	import * as Select from '$lib/components/ui/select';

	type Option = { value: string; label: string; disabled?: boolean };

	let {
		id,
		name,
		options,
		value = $bindable(''),
		placeholder = 'Choose an option',
		disabled = false
	}: {
		id: string;
		name?: string;
		options: Option[];
		value?: string;
		placeholder?: string;
		disabled?: boolean;
	} = $props();

	const placeholderLabel = $derived(
		options.find((option) => option.value === '')?.label ?? placeholder
	);
</script>

<Select.Root type="single" items={options} bind:value {name} {disabled}>
	<Select.Trigger {id} class="w-full">
		<Select.Value placeholder={placeholderLabel} />
	</Select.Trigger>
	<Select.Content>
		<Select.Group>
			{#each options as option (option.value)}
				<Select.Item value={option.value} label={option.label} disabled={option.disabled}>
					{option.label}
				</Select.Item>
			{/each}
		</Select.Group>
	</Select.Content>
</Select.Root>
