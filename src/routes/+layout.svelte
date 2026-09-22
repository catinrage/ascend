<script lang="ts">
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<meta name="theme-color" content="#09090b" />
	<meta name="mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
	<title>Ascend — Personal Training System</title>
</svelte:head>

<div class="dark bg-background text-foreground min-h-dvh antialiased">
	{@render children()}
</div>
