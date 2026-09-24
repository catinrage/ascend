<script lang="ts">
	// The Ascend mark (static/brand/ascend-logo.png) as vector shapes. The mountains use the
	// current text colour so the mark stays visible on dark and light backgrounds; the peak
	// keeps the brand green.
	let { class: className = '', title = 'Ascend' }: { class?: string; title?: string } = $props();

	const uid = $props.id();
	const gradientId = `ascend-peak-${uid}`;
</script>

<svg
	viewBox="80 280 1090 652"
	class={className}
	role="img"
	aria-label={title}
	xmlns="http://www.w3.org/2000/svg"
>
	<defs>
		<linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
			<stop offset="0%" stop-color="#06c47f" />
			<stop offset="100%" stop-color="#04916a" />
		</linearGradient>
	</defs>
	<polygon points="626,290 825,570 750,695 627,530 500,697 426,570" fill={`url(#${gradientId})`} />
	<g fill="currentColor">
		<polygon points="372,567 467,731 309,924 87,924" />
		<polygon points="627,625 871,924 376,924" />
		<polygon points="879,567 1162,924 937,924 782,731" />
	</g>
</svg>
