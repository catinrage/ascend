<script lang="ts">
	// The sun climbs as the passcode fills or the day's habits are completed.
	let { progress, class: className = '' }: { progress: number; class?: string } = $props();
	const id = $props.id();
</script>

<svg viewBox="0 0 540 222" class={className} aria-hidden="true" focusable="false">
	<defs>
		<radialGradient id={id + '-sky'}>
			<stop stop-color="currentColor" stop-opacity=".5" />
			<stop offset="1" stop-color="currentColor" stop-opacity="0" />
		</radialGradient>
		<linearGradient id={id + '-light'} x2="0" y2="1">
			<stop stop-color="var(--foreground)" />
			<stop offset=".32" stop-color="currentColor" />
			<stop offset="1" stop-color="currentColor" stop-opacity=".04" />
		</linearGradient>
	</defs>
	<ellipse cx="273" cy="147" rx="266" ry="146" fill={'url(#' + id + '-sky)'} />
	<g class="sun" style:transform={'translateY(' + (1 - progress) * 55 + 'px)'}>
		<circle cx="314" cy="55" r="32" fill={'url(#' + id + '-light)'} />
		<g fill="none" stroke="currentColor">
			<circle cx="314" cy="55" r="39" opacity=".36" />
			<circle cx="314" cy="55" r="48" opacity=".22" stroke-dasharray="1 5" />
		</g>
	</g>
	<g fill="currentColor">
		<path
			class="star"
			d="M167 47l1 5 5 1-5 1-1 5-1-5-5-1 5-1zM408 75l1 4 4 1-4 1-1 4-1-4-4-1 4-1z"
		/>
		<path
			d="M219 26h2v2h-2zM118 91h3v3h-3zM368 52h2v2h-2zM202 81h2v2h-2zM245 51h2v2h-2zM391 98h2v2h-2zM436 94h2v2h-2z"
		/>
		<path
			opacity=".3"
			d="M0 166l91-54 35 21 50-42 14 12 20-5 62 47 89-58 45 39 45-23 89 51v68H0Z"
		/>
	</g>
	<g fill="var(--surface, var(--background))">
		<path d="M0 177l125-62 55 31 77-86 26 33 11 5 46 50 42-32 31 17 51-11 76 57v43H0Z" />
		<path
			fill={'url(#' + id + '-light)'}
			d="M257 60l26 33 11 5 46 50 42-32 31 17 51-11-62 40-30-10-49 41-68-87-21 17 15-38-33 21Z"
		/>
		<path
			fill="currentColor"
			opacity=".36"
			d="M180 146l77-86-41 46-5 17-28 37-58-45 19 21-33-10-55 29 69-40Z"
		/>
		<path
			d="M257 60l26 33 11 5 46 50-39-29-12-2-9-13-7-1-4-16zM0 147l83-9 68 30 55-32 58 38 41-24 26 13 83-30 47 15 79-31v105H0Z"
		/>
		<path
			fill="currentColor"
			opacity=".18"
			d="M83 138l68 30 55-32-14 21-38 27zM264 174l41-24-11 15-28 15zM331 163l83-30-40 29-34 7-41 22z"
		/>
	</g>
</svg>

<style>
	svg {
		color: var(--highlight);
		mask-image: radial-gradient(ellipse 52% 56% at 50% 45%, black 47%, transparent 100%);
	}
	@media (prefers-reduced-motion: no-preference) {
		.sun {
			transition: transform 550ms cubic-bezier(0.16, 1, 0.3, 1);
		}
		.star {
			animation: glint 2s ease-in-out 2 alternate;
		}
	}
	@keyframes glint {
		to {
			opacity: 0.2;
		}
	}
</style>
