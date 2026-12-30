<script lang="ts">
	import '../app.css';
	import LockGate from '$lib/components/lock/LockGate.svelte';
	import { onMount } from 'svelte';
	import { listenForHabits } from '$lib/client/habit-reminders';
	onMount(listenForHabits);

	let { children } = $props();
</script>

<svelte:head>
	<meta name="theme-color" content="#09090b" />
	<meta name="mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
	<title>Ascend — Personal Training System</title>
</svelte:head>

<div class="bg-background text-foreground min-h-dvh antialiased">
	<LockGate>{@render children()}</LockGate>
</div>
