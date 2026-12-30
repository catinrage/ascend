import { defaults, type HabitConfig } from '$lib/schemas/habits';

export const kindNames = {
	check: 'Yes / no',
	quantity: 'Quantity',
	duration: 'Duration',
	counter: 'Counter',
	avoid: 'Avoidance',
	frequency: 'Times per week',
	range: 'Target range',
	checklist: 'Checklist',
	auto: 'Automatic'
};
export const sourceNames = {
	workout: 'Finish a workout',
	warmup: 'Complete a warm-up',
	protein: 'Hit protein target',
	calories: 'Stay within calorie budget',
	weight: 'Weigh in',
	photo: 'Take a progress photo'
};
export const simple = (kind: string) => ['check', 'frequency'].includes(kind);
export const measured = (kind: string) =>
	['counter', 'duration', 'quantity', 'range'].includes(kind);
export function formatGoal(c: HabitConfig) {
	if (c.kind === 'frequency') return c.target + '× per week';
	if (c.kind === 'checklist') return c.items.length + ' tasks';
	if (c.kind === 'auto') return sourceNames[c.source];
	if (c.kind === 'avoid') return 'Stay clear today';
	if (measured(c.kind))
		return (
			c.target +
			(c.kind === 'range' ? '–' + c.max : '') +
			' ' +
			(c.kind === 'duration' ? 'min' : c.unit)
		);
	return '';
}
function preset(name: string, config: Partial<HabitConfig>, weekdays = '1234560') {
	return { name, config: { ...defaults, ...config }, weekdays, archived: false };
}
const water = preset('Drink water', {
	icon: 'water',
	kind: 'quantity',
	target: 2,
	unit: 'L',
	color: 'Sky',
	category: 'Nutrition'
});
const protein = preset('Hit protein target', {
	kind: 'auto',
	source: 'protein',
	icon: 'apple',
	category: 'Nutrition',
	routine: 'Evening'
});
const walk = preset('Go for a walk', {
	kind: 'duration',
	target: 20,
	minimum: 5,
	icon: 'steps',
	category: 'Movement',
	routine: 'Afternoon'
});
const sleep = preset('Sleep', {
	kind: 'range',
	target: 7,
	max: 9,
	unit: 'hours',
	icon: 'moon',
	routine: 'Morning',
	color: 'Lilac'
});
const stretch = preset('Stretch', {
	kind: 'duration',
	target: 10,
	minimum: 3,
	icon: 'timer',
	routine: 'Evening',
	color: 'Gold'
});
const read = preset('Read', {
	kind: 'duration',
	target: 20,
	minimum: 5,
	icon: 'book',
	routine: 'Evening'
});
export const templates = [
	{
		title: 'Cut back on scrolling',
		rows: [
			preset('Late-night scrolling', {
				kind: 'avoid',
				icon: 'moon',
				color: 'Lilac',
				routine: 'Evening',
				category: 'Digital wellbeing'
			})
		]
	},
	{
		title: 'Muscle building',
		rows: [
			protein,
			preset(
				'Finish training',
				{ kind: 'auto', source: 'workout', icon: 'gym', routine: 'Afternoon' },
				'135'
			)
		]
	},
	{
		title: 'Fat loss',
		rows: [
			walk,
			preset('Stay within calorie budget', {
				kind: 'auto',
				source: 'calories',
				icon: 'apple',
				routine: 'Evening'
			})
		]
	},
	{ title: 'Recovery and mobility', rows: [stretch, walk] },
	{
		title: 'Sleep optimization',
		rows: [
			sleep,
			preset('No screens before bed', { kind: 'avoid', icon: 'moon', routine: 'Evening' })
		]
	},
	{
		title: 'Discipline and productivity',
		rows: [
			read,
			preset('Deep work', { kind: 'frequency', target: 3, icon: 'timer', routine: 'Morning' })
		]
	},
	{ title: 'Nutrition consistency', rows: [water, protein] },
	{
		title: 'Morning routine',
		rows: [
			preset('Start the day', {
				kind: 'checklist',
				items: ['Drink water', 'Plan the day', 'Move for five minutes'],
				icon: 'sun',
				routine: 'Morning',
				color: 'Gold'
			})
		]
	},
	{ title: 'Evening routine', rows: [stretch, read] },
	{
		title: '30-day hydration challenge',
		rows: [{ ...water, config: { ...water.config, challenge: 30 } }]
	},
	{
		title: '75-day discipline challenge',
		rows: [
			preset('Daily discipline', {
				kind: 'checklist',
				items: ['Move', 'Read', 'Reflect'],
				challenge: 75,
				icon: 'sun',
				color: 'Gold'
			})
		]
	}
];
