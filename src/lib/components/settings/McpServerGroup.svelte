<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EyeOffIcon from '@lucide/svelte/icons/eye-off';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import ServerIcon from '@lucide/svelte/icons/server';
	import ListGroup from '$lib/components/list/ListGroup.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { Switch } from '$lib/components/ui/switch';
	import { mcpServer } from '$lib/mobile/mcp.svelte';

	let showToken = $state(false);
	let portInput = $state(String(mcpServer.port));
	let copied = $state<'json' | 'url' | null>(null);
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;

	const maskedToken = $derived(
		mcpServer.token.length > 8
			? `${mcpServer.token.slice(0, 4)}••••••••${mcpServer.token.slice(-4)}`
			: '••••••••'
	);

	const mcpJsonSnippet = $derived(
		JSON.stringify(
			{
				mcpServers: {
					ascend: {
						url: mcpServer.primaryUrl,
						headers: {
							Authorization: `Bearer ${mcpServer.token}`
						}
					}
				}
			},
			null,
			2
		)
	);

	const urlWithToken = $derived(
		`${mcpServer.primaryUrl}?token=${encodeURIComponent(mcpServer.token)}`
	);

	async function copyText(kind: 'json' | 'url', value: string) {
		try {
			await navigator.clipboard.writeText(value);
			copied = kind;
			clearTimeout(copiedTimer);
			copiedTimer = setTimeout(() => (copied = null), 2000);
		} catch {
			// Ignore clipboard permission errors on restricted WebViews.
		}
	}

	async function applyPort() {
		const parsed = Number(portInput.trim());
		await mcpServer.setPort(parsed);
		portInput = String(mcpServer.port);
	}
</script>

<ListGroup
	title="Local MCP server"
	description="Connect an AI assistant on the same Wi-Fi network directly to your on-device Ascend database."
>
	<div class="flex flex-col gap-4 px-4 py-4">
		<Field.Field orientation="horizontal">
			<Field.FieldContent>
				<Field.FieldLabel for="mcp-enabled" class="flex items-center gap-2">
					<ServerIcon class="text-muted-foreground size-4" />
					<span>Enable LAN MCP server</span>
					{#if mcpServer.running}
						<Badge class="bg-highlight/15 text-highlight border-highlight/20 h-5 px-1.5 text-[10px]"
							>Running</Badge
						>
					{/if}
				</Field.FieldLabel>
				<Field.FieldDescription>
					Listens over your local Wi-Fi while Ascend is open. Bearer token required.
				</Field.FieldDescription>
			</Field.FieldContent>
			<Switch
				id="mcp-enabled"
				checked={mcpServer.running || mcpServer.enabled}
				disabled={mcpServer.busy}
				onCheckedChange={(checked) => void mcpServer.setEnabled(checked)}
			/>
		</Field.Field>

		{#if mcpServer.running}
			<div class="bg-muted/40 flex flex-col gap-2 rounded-2xl p-3 text-xs">
				<div class="flex items-center justify-between gap-2">
					<span class="text-muted-foreground font-medium">Endpoint URL</span>
					<span class="text-muted-foreground tabular-nums">
						{mcpServer.requestCount}
						{mcpServer.requestCount === 1 ? 'request' : 'requests'}
					</span>
				</div>
				{#if mcpServer.urls.length > 0}
					{#each mcpServer.urls as url (url)}
						<code class="text-foreground font-mono text-xs break-all tabular-nums">{url}</code>
					{/each}
				{:else}
					<p class="text-muted-foreground">
						No Wi-Fi IP detected yet. Connect this phone to Wi-Fi and tap refresh.
					</p>
				{/if}
				<div class="flex justify-end pt-1">
					<Button
						variant="ghost"
						size="sm"
						class="h-7 px-2 text-xs"
						onclick={() => void mcpServer.refreshStatus()}
					>
						<RefreshCwIcon data-icon="inline-start" class="size-3.5" />Refresh IP
					</Button>
				</div>
			</div>
		{/if}

		<div class="grid grid-cols-[1fr_auto] items-end gap-2">
			<Field.Field>
				<Field.FieldLabel for="mcp-port">Port</Field.FieldLabel>
				<Input
					id="mcp-port"
					bind:value={portInput}
					inputmode="numeric"
					autocomplete="off"
					disabled={mcpServer.busy || mcpServer.running}
					class="tabular-nums"
				/>
			</Field.Field>
			<Button
				variant="outline"
				disabled={mcpServer.busy ||
					mcpServer.running ||
					portInput.trim() === String(mcpServer.port)}
				onclick={() => void applyPort()}
			>
				Save port
			</Button>
		</div>

		<Field.Field>
			<Field.FieldLabel for="mcp-token">Bearer token</Field.FieldLabel>
			<div class="flex items-center gap-2">
				<Input
					id="mcp-token"
					readonly
					value={showToken ? mcpServer.token : maskedToken}
					class="font-mono text-xs"
				/>
				<Button
					variant="outline"
					size="icon"
					aria-label={showToken ? 'Hide token' : 'Show token'}
					onclick={() => (showToken = !showToken)}
				>
					{#if showToken}<EyeOffIcon class="size-4" />{:else}<EyeIcon class="size-4" />{/if}
				</Button>
				<Button
					variant="outline"
					size="icon"
					aria-label="Rotate token"
					disabled={mcpServer.busy}
					onclick={() => void mcpServer.rotateToken()}
				>
					{#if mcpServer.busy}<Spinner class="size-4" />{:else}<RefreshCwIcon class="size-4" />{/if}
				</Button>
			</div>
			<Field.FieldDescription>
				Rotate immediately invalidates the old token and restarts the server if running.
			</Field.FieldDescription>
		</Field.Field>

		<div class="grid grid-cols-2 gap-2">
			<Button
				variant="outline"
				size="sm"
				disabled={mcpServer.urls.length === 0 && !mcpServer.running}
				onclick={() => void copyText('json', mcpJsonSnippet)}
			>
				{#if copied === 'json'}<CheckIcon data-icon="inline-start" />{:else}<CopyIcon
						data-icon="inline-start"
					/>{/if}Copy MCP JSON
			</Button>
			<Button
				variant="outline"
				size="sm"
				disabled={mcpServer.urls.length === 0 && !mcpServer.running}
				onclick={() => void copyText('url', urlWithToken)}
			>
				{#if copied === 'url'}<CheckIcon data-icon="inline-start" />{:else}<CopyIcon
						data-icon="inline-start"
					/>{/if}Copy URL + token
			</Button>
		</div>

		{#if mcpServer.lastError}
			<p class="text-destructive text-xs" role="alert">{mcpServer.lastError}</p>
		{/if}
	</div>
</ListGroup>
