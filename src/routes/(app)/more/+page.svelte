<script lang="ts">
	import AppleIcon from '@lucide/svelte/icons/apple';
	import CalendarDaysIcon from '@lucide/svelte/icons/calendar-days';
	import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
	import ListChecksIcon from '@lucide/svelte/icons/list-checks';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import TargetIcon from '@lucide/svelte/icons/target';
	import TimerIcon from '@lucide/svelte/icons/timer';
	import TrophyIcon from '@lucide/svelte/icons/trophy';
	import WrenchIcon from '@lucide/svelte/icons/wrench';
	import ListGroup from '$lib/components/list/ListGroup.svelte';
	import ListRow from '$lib/components/list/ListRow.svelte';
	import { Badge } from '$lib/components/ui/badge';

	const groups = [
		{
			title: 'Assistant',
			links: [
				{
					href: '/assistant',
					label: 'Ask Ascend',
					description: 'An AI assistant that reads your own training data',
					icon: SparklesIcon
				}
			]
		},
		{
			title: 'Training',
			links: [
				{
					href: '/achievements',
					label: 'Achievements',
					description: 'Badges, streaks and your level',
					icon: TrophyIcon
				},
				{
					href: '/exercises',
					label: 'Exercises',
					description: 'Movements, muscles and load tracking',
					icon: DumbbellIcon
				},
				{
					href: '/equipment',
					label: 'Equipment',
					description: 'Bars, plates and the plate calculator',
					icon: WrenchIcon
				},
				{
					href: '/timers',
					label: 'Timers',
					description: 'Rest, stopwatch and intervals',
					icon: TimerIcon
				}
			]
		},
		{
			title: 'Tracking',
			links: [
				{
					href: '/habits',
					label: 'Habits',
					description: 'Daily check-ins, streaks and history',
					icon: ListChecksIcon
				},
				{
					href: '/nutrition',
					label: 'Nutrition',
					description: 'Calories, macros, foods and meals',
					icon: AppleIcon
				},
				{
					href: '/goals',
					label: 'Goals',
					description: 'Bodyweight, strength and consistency targets',
					icon: TargetIcon
				},
				{
					href: '/calendar',
					label: 'Calendar',
					description: 'Workouts, weigh-ins and nutrition by day',
					icon: CalendarDaysIcon
				}
			]
		},
		{
			title: 'App',
			links: [
				{
					href: '/settings',
					label: 'Settings',
					description: 'Workout preferences, backups and data',
					icon: SettingsIcon
				}
			]
		}
	];
</script>

<main class="flex flex-col gap-6 p-4">
	<header class="flex flex-col gap-1">
		<Badge variant="outline">MORE</Badge>
		<h1 class="text-3xl font-semibold tracking-tight">Everything else</h1>
		<p class="text-muted-foreground text-sm">The tools that support your training.</p>
	</header>
	{#each groups as group (group.title)}
		<ListGroup title={group.title}>
			{#each group.links as link (link.href)}
				<ListRow
					href={link.href}
					icon={link.icon}
					label={link.label}
					description={link.description}
					tone="primary"
				/>
			{/each}
		</ListGroup>
	{/each}
</main>
