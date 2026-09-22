<script lang="ts">
	import UploadIcon from '@lucide/svelte/icons/upload';
	import { Button } from '$lib/components/ui/button';

	let {
		id,
		accept,
		capture,
		label = 'Choose file',
		ref = $bindable(),
		onchange
	}: {
		id: string;
		accept: string;
		capture?: 'environment' | 'user';
		label?: string;
		ref?: HTMLInputElement;
		onchange: (event: Event) => void | Promise<void>;
	} = $props();

	let selectedName = $state('No file selected');

	function handleChange(event: Event) {
		selectedName = (event.currentTarget as HTMLInputElement).files?.[0]?.name ?? 'No file selected';
		void onchange(event);
	}
</script>

<div class="flex min-w-0 items-center gap-3">
	<input
		{id}
		bind:this={ref}
		type="file"
		{accept}
		{capture}
		class="sr-only"
		tabindex="-1"
		onchange={handleChange}
	/>
	<Button type="button" variant="outline" onclick={() => ref?.click()}>
		<UploadIcon data-icon="inline-start" />{label}
	</Button>
	<span class="text-muted-foreground min-w-0 truncate text-xs">{selectedName}</span>
</div>
