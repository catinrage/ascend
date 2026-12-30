import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import {
	convertToModelMessages,
	isStepCount,
	streamText,
	tool,
	type LanguageModel,
	type ModelMessage,
	type UIMessage
} from 'ai';
import { z } from 'zod';
import { habitInsights } from '$lib/core/habits/insights';
import { getAppSettings } from '$lib/server/settings/service';
import { getToday } from '$lib/server/workouts/service';
import { describeSchema, runReadOnlyQuery } from './database-tool';
import { describeNetworkError } from './openrouter';
import type { AiConfig } from './settings';
import { openTransport } from './transport';

const MAX_TOOL_STEPS = 10;

const DATA_NOTES = `Data conventions (important for correct numbers):
- Weights are integer grams (columns ending _g): divide by 1000 for kg. Lengths ending _mm are millimetres.
- Timestamps are Unix epoch milliseconds. In SQL use datetime(col / 1000, 'unixepoch', 'localtime').
- Macros ending _x10 and rpe_x10 are stored times ten: divide by 10.
- Booleans are 0/1 integers.
- Training plans: training_plans (status active, draft, archived) → training_plan_days → planned_exercises → planned_sets. planned_exercises sharing a superset_group on a day are a superset, done in turns with rest after each round.
- Workouts: workout_sessions (status active, completed, abandoned) → workout_session_exercises → workout_sets.
  workout_sessions.kind is 'gym' for a day of the training plan or 'home' for exercises done at home on an off-gym day (no plan or plan day; not part of the coach's program).
  workout_sets.display_weight_g is the weight as entered (per hand for dumbbells); type 'warmup' sets do not count for records.
  exercises.load_type 'bodyweight_assisted' (assisted dip or pull-up machines, band-assisted pull-ups): display_weight_g is the assistance that helps, so LESS weight is progress. Those sets keep it in assistance_weight_g with normalized_external_weight_g NULL (no volume).
  Sets done one side at a time (exercises.unilateral = 1, e.g. concentration curls) keep each side in weight_left_g/weight_right_g with reps_left/reps_right or duration_left_seconds/duration_right_seconds; reps, duration_seconds and display_weight_g then hold the stronger side. Volume adds both sides.
- exercises.measure is 'reps' or 'duration'. Timed exercises (planks, hangs, stretches, cardio) store workout_sets.duration_seconds with reps NULL, and planned_sets.target_duration_seconds instead of min_reps/max_reps.
  A set done in pieces has workout_sets.bouts_json (e.g. [10,10,10]: a 30 s hang done as three 10 s hangs, or [5,3,2] reps with pauses); reps/duration_seconds hold the total. Treat such a set as below the prescription, not as an unbroken one.
- workout_sessions: satisfaction (1 rough … 5 great) and reflection are the owner's own rating and notes when finishing; warmup_started_at/warmup_ended_at time the warm-up (ended without a start = skipped).
- workout_session_exercises with planned_exercise_id NULL were added on the day (not in the plan). continued_from_id marks an exercise switched to mid-way (e.g. push-ups too hard → incline push-ups); the earlier row keeps its sets.
- exercises holds the whole library (~900 movements); find one with name LIKE '%bench%'. exercise_muscles links muscles with role and contribution.
- Body: body_weight_entries, body_measurements, body_phases, progress_photos. Goals: goals (type 'reps' goals on timed exercises have unit 's' and target_value in seconds). Nutrition: foods, nutrition_entries, nutrition_targets, saved_meals.`;

function systemPrompt(timezone: string) {
	const now = new Date();
	return `You are the coaching assistant inside Ascend, a personal training log used by one person.
You can read all of their data through the tools. Base every number on their data; if something was never logged, say so rather than guessing.
You may explain and suggest, but their coach writes the program, and you never diagnose pain or injuries: suggest a professional when health comes up.

Reply in the language the user writes in. Keep answers short and concrete, in plain text: short paragraphs and "-" lists, no markdown tables or headings. Use kg.

Now: ${now.toISOString()} (the owner's timezone setting is ${timezone}).

${DATA_NOTES}

Database schema (SQLite):
${describeSchema()}`;
}

const tools = {
	get_habit_insights: habitInsights,
	query_database: tool({
		description:
			'Run one read-only SQLite SELECT query against the owner’s Ascend data. Returns at most 200 rows; aggregate or add LIMIT for large tables.',
		inputSchema: z.object({
			purpose: z
				.string()
				.describe('A few words shown to the user, e.g. "Checking bench press history"'),
			sql: z.string().describe('A single SELECT (or WITH … SELECT) statement')
		}),
		execute: async ({ sql }) => {
			try {
				return runReadOnlyQuery(sql);
			} catch (error) {
				return { error: error instanceof Error ? error.message : 'Query failed.' };
			}
		}
	}),
	get_today: tool({
		description:
			'Today’s overview: the active plan, the next training day, the last session, body weight and today’s nutrition.',
		inputSchema: z.object({}),
		execute: async () => getToday()
	})
};

/** Runs the assistant's tool loop against any language model. */
export function runAssistant(options: {
	model: LanguageModel;
	messages: ModelMessage[];
	timezone: string;
	abortSignal?: AbortSignal;
	onDone?: () => void;
}) {
	return streamText({
		model: options.model,
		system: systemPrompt(options.timezone),
		messages: options.messages,
		tools,
		stopWhen: isStepCount(MAX_TOOL_STEPS),
		abortSignal: options.abortSignal,
		onEnd: options.onDone,
		onError: options.onDone,
		onAbort: options.onDone
	});
}

/** Streams an assistant reply for the chat, routing every OpenRouter request through the configured transport. */
export async function streamAssistantReply(
	config: AiConfig,
	messages: UIMessage[],
	abortSignal: AbortSignal
) {
	const { timezone } = await getAppSettings();
	const transport = openTransport(config);
	const close = () => void transport.close();
	try {
		const openrouter = createOpenRouter({ apiKey: config.apiKey, fetch: transport.fetch });
		const result = runAssistant({
			model: openrouter(config.model),
			messages: await convertToModelMessages(messages, { tools }),
			timezone,
			abortSignal,
			onDone: close
		});
		return result.toUIMessageStreamResponse({
			onError: (error) => describeNetworkError(error, config)
		});
	} catch (error) {
		close();
		throw error;
	}
}
