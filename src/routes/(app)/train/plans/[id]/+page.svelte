<script lang="ts">
	import { errorMessage } from '$lib/errors';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import ArchiveIcon from '@lucide/svelte/icons/archive';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import CalendarCheckIcon from '@lucide/svelte/icons/calendar-check';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PlayIcon from '@lucide/svelte/icons/play';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import AppLoading from '$lib/components/AppLoading.svelte';
	import PlanDayCard from '$lib/components/plans/PlanDayCard.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Empty from '$lib/components/ui/empty';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Spinner } from '$lib/components/ui/spinner';
	import { Textarea } from '$lib/components/ui/textarea';
	import { getExerciseSummaries } from '$lib/features/library/library.remote';
	import {
		activateTrainingPlan,
		addPlanDay,
		archiveTrainingPlan,
		duplicatePlan,
		getPlanEditorData,
		savePlan
	} from '$lib/features/training/training.remote';

	// One await for all of the page's queries: they load in parallel and resolve together.
	const [editor, library] = $derived(
		await Promise.all([getPlanEditorData(page.params.id!), getExerciseSummaries()])
	);
	const statusLabel: Record<string, string> = {
		active: 'CURRENT PLAN',
		draft: 'UPCOMING',
		archived: 'PAST PLAN',
		completed: 'COMPLETED'
	};

	let detailsOpen = $state(false);
	let name = $state('');
	let coachNotes = $state('');
	let busy = $state<string | null>(null);
	let message = $state('');

	async function refresh() {
		await invalidateAll();
	}

	async function act(key: string, action: () => Promise<unknown>) {
		busy = key;
		message = '';
		try {
			await action();
		} catch (error) {
			message = errorMessage(error, 'Something went wrong. Try again.');
		} finally {
			busy = null;
		}
	}

	function openDetails() {
		if (!editor) return;
		name = editor.plan.name;
		coachNotes = editor.plan.coachNotes ?? '';
		detailsOpen = true;
	}

	const saveDetails = () =>
		act('details', async () => {
			if (!editor) return;
			await savePlan({
				id: editor.plan.id,
				name,
				description: editor.plan.description,
				coachNotes: coachNotes.trim() || null
			});
			detailsOpen = false;
			await refresh();
		});

	const duplicate = () =>
		act('duplicate', async () => {
			if (!editor) return;
			const copy = await duplicatePlan({ id: editor.plan.id });
			await goto(`/train/plans/${copy.id}`);
		});

	const activate = () =>
		act('activate', async () => {
			if (!editor) return;
			await activateTrainingPlan({ id: editor.plan.id });
			await refresh();
		});

	const archive = () =>
		act('archive', async () => {
			if (!editor) return;
			await archiveTrainingPlan({ id: editor.plan.id });
			await refresh();
		});

	const addDay = () =>
		act('day', async () => {
			if (!editor) return;
			await addPlanDay({ planId: editor.plan.id });
			await refresh();
		});
</script>

<svelte:boundary>
	<main class="flex flex-col gap-5 p-4">
		<Button href="/train/plans" variant="ghost" size="sm" class="self-start">
			<ArrowLeftIcon data-icon="inline-start" />Plans
		</Button>
		{#if editor}
			<header class="flex flex-col gap-2">
				<div class="flex items-center gap-2">
					<Badge variant={editor.plan.status === 'active' ? 'default' : 'outline'}>
						{statusLabel[editor.plan.status] ?? editor.plan.status.toUpperCase()}
					</Badge>
					<span class="text-muted-foreground text-xs">
						{editor.days.length} days per week
					</span>
				</div>
				<div class="flex items-start justify-between gap-3">
					<h1 class="text-3xl font-semibold tracking-tight">{editor.plan.name}</h1>
					{#if editor.plan.editable && !detailsOpen}
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Edit plan details"
							onclick={openDetails}><PencilIcon /></Button
						>
					{/if}
				</div>
				{#if editor.plan.coachNotes && !detailsOpen}
					<p class="text-muted-foreground text-sm whitespace-pre-line">{editor.plan.coachNotes}</p>
				{/if}
			</header>

			{#if detailsOpen}
				<Card.Root>
					<Card.Content>
						<Field.FieldGroup>
							<Field.Field>
								<Field.FieldLabel for="plan-name">Plan name</Field.FieldLabel>
								<Input id="plan-name" bind:value={name} maxlength={120} />
							</Field.Field>
							<Field.Field>
								<Field.FieldLabel for="plan-coach-notes">Coach notes</Field.FieldLabel>
								<Textarea
									id="plan-coach-notes"
									bind:value={coachNotes}
									maxlength={3000}
									placeholder="Progression rules, deload week, anything the coach said…"
								/>
							</Field.Field>
							<div class="grid grid-cols-2 gap-2">
								<Button variant="outline" onclick={() => (detailsOpen = false)}>Cancel</Button>
								<Button disabled={busy === 'details'} onclick={saveDetails}>
									{#if busy === 'details'}<Spinner data-icon="inline-start" />{/if}Save
								</Button>
							</div>
						</Field.FieldGroup>
					</Card.Content>
				</Card.Root>
			{/if}

			<div class="flex flex-wrap gap-2">
				{#if editor.plan.status !== 'active'}
					<Button disabled={busy !== null} onclick={activate}>
						{#if busy === 'activate'}<Spinner data-icon="inline-start" />{:else}<PlayIcon
								data-icon="inline-start"
							/>{/if}Make this my current plan
					</Button>
				{/if}
				<Button variant="outline" disabled={busy !== null} onclick={duplicate}>
					{#if busy === 'duplicate'}<Spinner data-icon="inline-start" />{:else}<CopyIcon
							data-icon="inline-start"
						/>{/if}Duplicate
				</Button>
				{#if editor.plan.status !== 'archived'}
					<Button variant="ghost" disabled={busy !== null} onclick={archive}>
						{#if busy === 'archive'}<Spinner data-icon="inline-start" />{:else}<ArchiveIcon
								data-icon="inline-start"
							/>{/if}Archive
					</Button>
				{/if}
			</div>
			{#if !editor.plan.editable}
				<p class="text-muted-foreground text-sm">
					Past plans are kept exactly as they were so your history stays accurate. Duplicate it to
					reuse the program.
				</p>
			{/if}
			{#if message}<p class="text-destructive text-sm">{message}</p>{/if}

			<div class="flex flex-col gap-4" data-stagger>
				{#each editor.days as day, index (day.id)}
					<PlanDayCard
						{day}
						{index}
						dayCount={editor.days.length}
						editable={editor.plan.editable}
						{library}
						onChanged={refresh}
					/>
				{/each}
			</div>

			{#if editor.plan.editable && editor.days.length < 7}
				<Button variant="outline" disabled={busy !== null} onclick={addDay}>
					{#if busy === 'day'}<Spinner data-icon="inline-start" />{:else}<PlusIcon
							data-icon="inline-start"
						/>{/if}Add day {editor.days.length + 1}
				</Button>
			{/if}
		{:else}
			<Empty.Root class="border-border border">
				<Empty.Header>
					<Empty.Media variant="icon"><CalendarCheckIcon /></Empty.Media>
					<Empty.Title>Plan not found</Empty.Title>
					<Empty.Description>It may have been removed by a backup restore.</Empty.Description>
				</Empty.Header>
			</Empty.Root>
		{/if}
	</main>

	{#snippet pending()}
		<AppLoading label="Loading plan" />
	{/snippet}
</svelte:boundary>
