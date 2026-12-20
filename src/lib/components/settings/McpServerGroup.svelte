<script lang="ts">
	import { onDestroy } from 'svelte';
	import CheckIcon from '@lucide/svelte/icons/check';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EyeOffIcon from '@lucide/svelte/icons/eye-off';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import ServerIcon from '@lucide/svelte/icons/server';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import ListGroup from '$lib/components/list/ListGroup.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { Switch } from '$lib/components/ui/switch';
	import { buildMcpAgentPrompt, buildMcpConfigObject } from '$lib/mobile/mcp-handler';
	import { mcpServer } from '$lib/mobile/mcp.svelte';

	let showToken = $state(false);
	let portInput = $state(String(mcpServer.port));
	let copied = $state<'agent' | 'json' | 'url' | null>(null);
	let copyError = $state('');
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;

	onDestroy(() => clearTimeout(copiedTimer));

	const maskedToken = $derived(
		mcpServer.token.length > 8
			? `${mcpServer.token.slice(0, 4)}••••••••${mcpServer.token.slice(-4)}`
			: '••••••••'
	);

	const mcpJsonSnippet = $derived(
		JSON.stringify(buildMcpConfigObject(mcpServer.primaryUrl, mcpServer.token), null, 2)
	);

	const urlWithToken = $derived(
		`${mcpServer.primaryUrl}?token=${encodeURIComponent(mcpServer.token)}`
	);

	async function writeClipboard(text: string): Promise<boolean> {
		try {
			if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(text);
				return true;
			}
		} catch {
			// Fall back to a hidden textarea copy for restricted Android WebViews.
		}
		if (typeof document === 'undefined') return false;
		const textarea = document.createElement('textarea');
		textarea.value = text;
		textarea.setAttribute('readonly', '');
		textarea.style.position = 'fixed';
		textarea.style.top = '-9999px';
		textarea.style.left = '-9999px';
		document.body.appendChild(textarea);
		textarea.focus();
		textarea.select();
		try {
			return document.execCommand('copy');
		} catch {
			return false;
		} finally {
			document.body.removeChild(textarea);
		}
	}

	async function copyText(kind: 'agent' | 'json' | 'url', value: string, durationMs = 2000) {
		copyError = '';
		const ok = await writeClipboard(value);
		if (!ok) {
			copyError = 'Could not access clipboard. Show the token and copy manually.';
			return;
		}
		copied = kind;
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => (copied = null), durationMs);
	}

	async function copyForAgent() {
		copyError = '';
		if (!mcpServer.running && mcpServer.supported) {
			const ok = await mcpServer.start();
			if (!ok) return;
		}
		const prompt = buildMcpAgentPrompt({
			primaryUrl: mcpServer.primaryUrl,
			urls: mcpServer.urls,
			port: mcpServer.port,
			token: mcpServer.token,
			running: mcpServer.running
		});
		await copyText('agent', prompt, 2500);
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

		<div class="flex flex-col gap-2">
			<Button class="w-full" disabled={mcpServer.busy} onclick={() => void copyForAgent()}>
				{#if mcpServer.busy}
					<Spinner data-icon="inline-start" />
				{:else if copied === 'agent'}
					<CheckIcon data-icon="inline-start" />
				{:else}
					<SparklesIcon data-icon="inline-start" />
				{/if}
				{#if copied === 'agent'}
					Copied — paste into your AI agent
				{:else if mcpServer.running || !mcpServer.supported}
					Copy setup for AI agent
				{:else}
					Start &amp; copy setup for AI agent
				{/if}
			</Button>
			<p class="text-muted-foreground text-xs">
				Copies instructions, LAN URL, token, MCP config, and available tools so you can paste
				straight into your agent chat.
			</p>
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
		</div>

		{#if copyError}
			<p class="text-destructive text-xs" role="alert">{copyError}</p>
		{/if}
		{#if mcpServer.lastError}
			<p class="text-destructive text-xs" role="alert">{mcpServer.lastError}</p>
		{/if}
	</div>
</ListGroup>
