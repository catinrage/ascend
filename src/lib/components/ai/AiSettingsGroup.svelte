<script lang="ts">
	import { onMount } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import NetworkIcon from '@lucide/svelte/icons/network';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import AppSelect from '$lib/components/AppSelect.svelte';
	import ModelPicker from '$lib/components/ai/ModelPicker.svelte';
	import ListGroup from '$lib/components/list/ListGroup.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { Switch } from '$lib/components/ui/switch';
	import { loadCatalog, saveCatalog, type CatalogModel } from '$lib/ai/catalog';
	import { joinProxy } from '$lib/ai/proxy';
	import { errorMessage } from '$lib/errors';
	import {
		getAiSettings,
		getModelCatalog,
		saveAiSettings,
		testAiConnection
	} from '$lib/features/ai/ai.remote';
	import { cn } from '$lib/utils';

	const isLocalDb = typeof __ASCEND_LOCAL_DB__ !== 'undefined' && __ASCEND_LOCAL_DB__;
	const saved = await getAiSettings();

	let apiKey = $state('');
	// Form fields start from the saved settings; after that the form is the source of truth.
	let hasKey = $state(saved.hasKey);
	let keyHint = $state(saved.keyHint);
	let model = $state(saved.model);
	let proxy = $state({ ...saved.proxy });
	let proxyEnabled = $state(saved.proxyEnabled);
	let models = $state<CatalogModel[]>([]);
	let fetchedAt = $state(0);
	let busy = $state<'save' | 'catalog' | 'proxy' | 'model' | 'clear' | null>(null);
	let status = $state<{ tone: 'success' | 'error'; text: string } | null>(null);

	onMount(() => {
		const cached = loadCatalog();
		if (cached) {
			models = cached.models;
			fetchedAt = cached.fetchedAt;
		}
	});

	const protocolOptions = [
		{ value: 'socks5:', label: 'SOCKS5' },
		{ value: 'socks5h:', label: 'SOCKS5h (DNS via proxy)' }
	];

	function form() {
		return { apiKey: apiKey.trim() || undefined, model, proxy, proxyEnabled };
	}

	async function run(kind: NonNullable<typeof busy>, action: () => Promise<string>) {
		busy = kind;
		status = null;
		try {
			if (proxyEnabled) joinProxy(proxy);
			status = { tone: 'success', text: await action() };
		} catch (error) {
			status = { tone: 'error', text: errorMessage(error, 'The request failed.') };
		} finally {
			busy = null;
		}
	}

	const save = () =>
		run('save', async () => {
			await saveAiSettings({ ...form(), clearKey: false });
			if (apiKey.trim()) {
				hasKey = true;
				keyHint = apiKey.trim().slice(-4);
				apiKey = '';
			}
			return 'AI settings saved.';
		});

	const clearKey = () =>
		run('clear', async () => {
			await saveAiSettings({ ...form(), apiKey: undefined, clearKey: true });
			hasKey = false;
			keyHint = '';
			return 'API key removed.';
		});

	const loadModels = () =>
		run('catalog', async () => {
			const catalog = saveCatalog(await getModelCatalog(form()));
			models = catalog.models;
			fetchedAt = catalog.fetchedAt;
			return `${models.length} models loaded.`;
		});

	const testProxy = () =>
		run('proxy', async () => (await testAiConnection({ ...form(), target: 'proxy' })).message);
	const testModel = () =>
		run('model', async () => (await testAiConnection({ ...form(), target: 'model' })).message);

	function since(at: number) {
		const minutes = Math.round((Date.now() - at) / 60_000);
		if (minutes < 1) return 'just now';
		if (minutes < 60) return `${minutes} min ago`;
		const hours = Math.round(minutes / 60);
		return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
	}
</script>

<ListGroup
	title="AI assistant"
	description={isLocalDb
		? 'Uses your own OpenRouter account directly from this device (or through your phone’s VPN).'
		: 'Uses your own OpenRouter account. Requests go from this server only.'}
>
	<div class="flex flex-col gap-4 px-4 py-4">
		<Field.Field>
			<Field.FieldLabel for="ai-api-key">OpenRouter API key</Field.FieldLabel>
			<Input
				id="ai-api-key"
				type="password"
				autocomplete="off"
				bind:value={apiKey}
				placeholder={hasKey ? `Saved · ends in ${keyHint}` : 'sk-or-v1-…'}
			/>
			<Field.FieldDescription>
				{#if hasKey}
					Leave empty to keep the saved key.
					<button
						type="button"
						class="text-destructive underline-offset-2 hover:underline"
						disabled={busy !== null}
						onclick={clearKey}>Remove saved key</button
					>
				{:else}
					Create one at openrouter.ai/keys. {isLocalDb
						? 'It is stored only inside this device’s Ascend database.'
						: 'It is stored on this server and never sent to your browser.'}
				{/if}
			</Field.FieldDescription>
		</Field.Field>

		<Field.Field>
			<div class="flex items-center justify-between gap-2">
				<Field.FieldLabel for="ai-model">Model</Field.FieldLabel>
				<Button variant="ghost" size="sm" disabled={busy !== null} onclick={loadModels}>
					{#if busy === 'catalog'}<Spinner data-icon="inline-start" />{:else}<RefreshCwIcon
							data-icon="inline-start"
						/>{/if}{models.length ? 'Refresh list' : 'Load models'}
				</Button>
			</div>
			<ModelPicker id="ai-model" {models} bind:value={model} disabled={busy !== null} />
			<Field.FieldDescription>
				{models.length
					? `${models.length} models · loaded ${since(fetchedAt)}. Prices are per million tokens.`
					: isLocalDb
						? 'Load the list directly from OpenRouter (or via your phone’s VPN).'
						: 'Load the list from OpenRouter (through the proxy when it is on).'}
			</Field.FieldDescription>
		</Field.Field>
	</div>

	{#if !isLocalDb}
		<div class="flex flex-col gap-4 px-4 py-4">
			<Field.Field orientation="horizontal">
				<Field.FieldContent>
					<Field.FieldLabel for="ai-proxy-enabled">Route through a SOCKS5 proxy</Field.FieldLabel>
					<Field.FieldDescription>
						Every request to OpenRouter, including the model list and tests.
					</Field.FieldDescription>
				</Field.FieldContent>
				<Switch id="ai-proxy-enabled" bind:checked={proxyEnabled} />
			</Field.Field>
			{#if proxyEnabled}
				<Field.FieldGroup class="grid grid-cols-[2fr_1fr] gap-3">
					<Field.Field>
						<Field.FieldLabel for="ai-proxy-host">Host</Field.FieldLabel>
						<Input
							id="ai-proxy-host"
							bind:value={proxy.host}
							autocomplete="off"
							autocapitalize="off"
							spellcheck={false}
							placeholder="127.0.0.1"
						/>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="ai-proxy-port">Port</Field.FieldLabel>
						<Input
							id="ai-proxy-port"
							bind:value={proxy.port}
							inputmode="numeric"
							placeholder="1080"
						/>
					</Field.Field>
				</Field.FieldGroup>
				<Field.FieldGroup class="grid grid-cols-2 gap-3">
					<Field.Field>
						<Field.FieldLabel for="ai-proxy-user"
							>Username <span class="text-muted-foreground">optional</span></Field.FieldLabel
						>
						<Input
							id="ai-proxy-user"
							bind:value={proxy.username}
							autocomplete="off"
							autocapitalize="off"
						/>
					</Field.Field>
					<Field.Field>
						<Field.FieldLabel for="ai-proxy-password"
							>Password <span class="text-muted-foreground">optional</span></Field.FieldLabel
						>
						<Input
							id="ai-proxy-password"
							type="password"
							bind:value={proxy.password}
							autocomplete="off"
						/>
					</Field.Field>
				</Field.FieldGroup>
				<Field.Field>
					<Field.FieldLabel for="ai-proxy-protocol">Protocol</Field.FieldLabel>
					<AppSelect id="ai-proxy-protocol" bind:value={proxy.protocol} options={protocolOptions} />
				</Field.Field>
			{/if}
		</div>
	{/if}

	<div class="flex flex-col gap-3 px-4 py-4">
		<Button disabled={busy !== null} onclick={save}>
			{#if busy === 'save'}<Spinner data-icon="inline-start" />{:else}<CheckIcon
					data-icon="inline-start"
				/>{/if}Save AI settings
		</Button>
		{#if isLocalDb}
			<Button variant="outline" disabled={busy !== null} onclick={testModel}>
				{#if busy === 'model'}<Spinner data-icon="inline-start" />{:else}<SparklesIcon
						data-icon="inline-start"
					/>{/if}Test AI
			</Button>
		{:else}
			<div class="grid grid-cols-2 gap-2">
				<Button variant="outline" disabled={busy !== null || !proxyEnabled} onclick={testProxy}>
					{#if busy === 'proxy'}<Spinner data-icon="inline-start" />{:else}<NetworkIcon
							data-icon="inline-start"
						/>{/if}Test proxy
				</Button>
				<Button variant="outline" disabled={busy !== null} onclick={testModel}>
					{#if busy === 'model'}<Spinner data-icon="inline-start" />{:else}<SparklesIcon
							data-icon="inline-start"
						/>{/if}Test AI
				</Button>
			</div>
		{/if}
		<p class="text-muted-foreground text-xs">
			Tests use the values above, even before saving. Test AI sends one tiny, billable request.
		</p>
		{#if status}
			<p
				class={cn(
					'flex items-start gap-1.5 text-sm',
					status.tone === 'error' ? 'text-destructive' : 'text-primary'
				)}
				aria-live="polite"
			>
				{#if status.tone === 'error'}<TriangleAlertIcon
						class="mt-0.5 size-4 shrink-0"
					/>{:else}<CheckIcon class="mt-0.5 size-4 shrink-0" />{/if}{status.text}
			</p>
		{/if}
	</div>
</ListGroup>
