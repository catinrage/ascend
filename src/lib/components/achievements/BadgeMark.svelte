<script lang="ts">
	import ActivityIcon from '@lucide/svelte/icons/activity';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import FlagIcon from '@lucide/svelte/icons/flag';
	import FlameIcon from '@lucide/svelte/icons/flame';
	import HouseIcon from '@lucide/svelte/icons/house';
	import ListChecksIcon from '@lucide/svelte/icons/list-checks';
	import LockOpenIcon from '@lucide/svelte/icons/lock-open';
	import ScaleIcon from '@lucide/svelte/icons/scale';
	import SunIcon from '@lucide/svelte/icons/sun';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import WeightIcon from '@lucide/svelte/icons/weight';
	import type { BadgeIcon } from '$lib/domain/achievements';
	import { cn } from '$lib/utils';

	let {
		icon,
		unlocked,
		class: className
	}: { icon: BadgeIcon; unlocked: boolean; class?: string } = $props();

	const icons = {
		flag: FlagIcon,
		calendar: CalendarIcon,
		flame: FlameIcon,
		activity: ActivityIcon,
		trophy: TrophyIcon,
		dumbbell: DumbbellIcon,
		unlock: LockOpenIcon,
		weight: WeightIcon,
		sun: SunIcon,
		list: ListChecksIcon,
		home: HouseIcon,
		scale: ScaleIcon
	};
	const Icon = $derived(icons[icon]);
</script>

<span
	class={cn(
		'flex size-10 shrink-0 items-center justify-center rounded-full',
		unlocked
			? 'bg-highlight/15 text-highlight ring-highlight/40 ring-1'
			: 'bg-muted text-muted-foreground/60',
		className
	)}
	aria-hidden="true"><Icon class="size-5" /></span
>
