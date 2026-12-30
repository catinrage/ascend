<script lang="ts">
	import { Chat } from '@ai-sdk/svelte';
	import { DefaultChatTransport, getToolName, isToolUIPart, type UIMessage } from 'ai';
	import { onMount, tick } from 'svelte';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import DatabaseIcon from '@lucide/svelte/icons/database';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import SquareIcon from '@lucide/svelte/icons/square';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Empty from '$lib/components/ui/empty';
	import { Spinner } from '$lib/components/ui/spinner';
	import { Textarea } from '$lib/components/ui/textarea';
	import { getAiSettings } from '$lib/features/ai/ai.remote';
	import { cn } from '$lib/utils';

	const STORAGE_KEY = 'ascend:assistant-chat:v1';
	const STARTERS = [
		'Review my habit streaks and suggest one change based on my recent check-ins.',
		'How did my last workout compare to the one before?',
		'Am I getting stronger on my main lifts?',
		'Summarize my body weight trend this month.',
		'Which muscles did I train least this week?'
	];

	const settings = $derived(await getAiSettings());
	const configured = $derived(settings.hasKey && Boolean(settings.model));

	const isLocalDb = typeof __ASCEND_LOCAL_DB__ !== 'undefined' && __ASCEND_LOCAL_DB__;
	const chat = new Chat({
		transport: new DefaultChatTransport({
			api: '/api/assistant',
			...(isLocalDb
				? {
						fetch: async (input, init) => {
							const { mobileAssistantFetch } = await import('$lib/mobile/ai');
							return mobileAssistantFetch(input, init);
						}
					}
				: {})
		})
	});
	let draft = $state('');
	let conversation = $state<HTMLElement>();
	const busy = $derived(chat.status === 'submitted' || chat.status === 'streaming');

	onMount(() => {
		if (new URLSearchParams(location.search).has('habits'))
			draft =
				STARTERS[0] + ' My time zone is ' + Intl.DateTimeFormat().resolvedOptions().timeZone + '.';
		try {
			const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as UIMessage[];
			if (Array.isArray(stored) && stored.length) chat.messages = stored;
		} catch {
			localStorage.removeItem(STORAGE_KEY);
		}
	});

	// Keep the conversation on this device once each reply has finished.
	$effect(() => {
		if (chat.status !== 'ready') return;
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(chat.messages));
		} catch {
			// Storage full or blocked: the chat still works, it just is not kept.
		}
	});

	$effect(() => {
		void chat.messages.length;
		void chat.lastMessage?.parts.length;
		void tick().then(() => conversation?.scrollIntoView({ block: 'end', behavior: 'smooth' }));
	});

	async function send(text = draft) {
		const message = text.trim();
		if (!message || busy) return;
		draft = '';
		await chat.sendMessage({ text: message });
	}

	function newChat() {
		chat.stop();
		chat.messages = [];
		localStorage.removeItem(STORAGE_KEY);
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
			event.preventDefault();
			void send();
		}
	}

	/** The server sends failures as JSON ({ message }); show just the message. */
	function readableError(error: Error) {
		try {
			const parsed = JSON.parse(error.message) as { message?: string };
			if (parsed.message) return parsed.message;
		} catch {
			// Not JSON: use the text as it is.
		}
		return error.message || 'The assistant could not answer. Try again.';
	}

	function toolLabel(part: UIMessage['parts'][number]) {
		if (!isToolUIPart(part)) return '';
		const input = part.input as { purpose?: string } | undefined;
		if (getToolName(part) === 'get_today') return "Looking at today's overview";
		return input?.purpose || 'Checking your data';
	}
</script>

<svelte:boundary>
	<main class="flex flex-col gap-4 px-4 pt-4 {configured ? 'pb-24' : 'pb-4'}">
		<header class="flex items-end justify-between gap-3">
			<div class="flex flex-col gap-1">
				<Badge variant="outline">ASSISTANT</Badge>
				<h1 class="text-3xl font-semibold tracking-tight">Ask Ascend</h1>
				<p class="text-muted-foreground text-sm">
					{configured
						? `Reads your plans, workouts, body and nutrition data · ${settings.model}`
						: 'Answers questions about your training from your own data.'}
				</p>
			</div>
			{#if configured && chat.messages.length}
				<Button size="sm" variant="outline" disabled={busy} onclick={newChat}>New chat</Button>
			{/if}
		</header>

		{#if !configured}
			<Empty.Root class="border-border border">
				<Empty.Header>
					<Empty.Media variant="icon"><SparklesIcon /></Empty.Media>
					<Empty.Title>Set up the assistant</Empty.Title>
					<Empty.Description>
						{isLocalDb
							? 'Add your OpenRouter API key and choose a model in Settings. Requests use your phone’s connection or VPN directly.'
							: 'Add your OpenRouter API key and choose a model in Settings. A SOCKS5 proxy is optional.'}
					</Empty.Description>
				</Empty.Header>
				<Empty.Content>
					<Button href="/settings"><SettingsIcon data-icon="inline-start" />Open Settings</Button>
				</Empty.Content>
			</Empty.Root>
		{:else}
			<section class="flex flex-1 flex-col gap-4" aria-label="Conversation" aria-live="polite">
				{#if chat.messages.length === 0}
					<div class="flex flex-col gap-2">
						<p class="text-muted-foreground text-sm">Try asking:</p>
						{#each STARTERS as starter (starter)}
							<button
								type="button"
								class="border-border bg-card hover:bg-muted/60 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors"
								onclick={() => send(starter)}>{starter}</button
							>
						{/each}
					</div>
				{/if}

				{#each chat.messages as message (message.id)}
					<article
						class={cn(
							'flex max-w-[92%] flex-col gap-2 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
							message.role === 'user'
								? 'bg-primary/15 self-end'
								: 'bg-card border-border self-start border'
						)}
					>
						{#each message.parts as part, index (index)}
							{#if part.type === 'text' && part.text.trim()}
								<p class="whitespace-pre-wrap">{part.text}</p>
							{:else if isToolUIPart(part)}
								<details class="text-muted-foreground text-xs">
									<summary class="flex cursor-pointer items-center gap-1.5 select-none">
										{#if part.state === 'output-available'}<DatabaseIcon
												class="size-3.5"
											/>{:else if part.state === 'output-error'}<TriangleAlertIcon
												class="size-3.5"
											/>{:else}<Spinner class="size-3.5" />{/if}
										{toolLabel(part)}
									</summary>
									{#if (part.input as { sql?: string } | undefined)?.sql}
										<pre
											class="bg-muted mt-1.5 overflow-x-auto rounded-lg p-2 font-mono text-[11px] whitespace-pre-wrap">{(
												part.input as { sql: string }
											).sql}</pre>
									{/if}
								</details>
							{/if}
						{/each}
					</article>
				{/each}

				{#if chat.status === 'submitted'}
					<div class="text-muted-foreground flex items-center gap-2 text-sm">
						<Spinner />Thinking…
					</div>
				{/if}
				{#if chat.error}
					<p class="text-destructive flex items-start gap-1.5 text-sm">
						<TriangleAlertIcon class="mt-0.5 size-4 shrink-0" />{readableError(chat.error)}
					</p>
				{/if}
				<div bind:this={conversation} class="scroll-mb-24"></div>
			</section>

			<form
				class="border-border/70 bg-background fixed inset-x-0 bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] z-40 mx-auto flex w-full max-w-md items-end gap-2 border-t px-4 py-3"
				onsubmit={(event) => {
					event.preventDefault();
					void send();
				}}
			>
				<Textarea
					bind:value={draft}
					rows={1}
					placeholder="Ask about your training…"
					aria-label="Message"
					class="max-h-40 min-h-11 resize-none"
					onkeydown={onKeydown}
				/>
				{#if busy}
					<Button
						type="button"
						size="icon"
						variant="outline"
						class="size-11 shrink-0"
						aria-label="Stop"
						onclick={() => chat.stop()}><SquareIcon /></Button
					>
				{:else}
					<Button
						type="submit"
						size="icon"
						class="size-11 shrink-0"
						aria-label="Send"
						disabled={!draft.trim()}><ArrowUpIcon /></Button
					>
				{/if}
			</form>
		{/if}
	</main>

	{#snippet pending()}
		<AppLoading label="Loading assistant" />
	{/snippet}
</svelte:boundary>
