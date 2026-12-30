import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import {
	APICallError,
	convertToModelMessages,
	isStepCount,
	streamText,
	tool,
	validateUIMessages,
	type UIMessage
} from 'ai';
import { z } from 'zod';
import { habitInsights } from '$lib/core/habits/insights';
import type { CatalogModel } from '$lib/ai/catalog';
import type { AiConfig } from '$lib/core/ai/settings';
import { getAiConfig } from '$lib/core/ai/settings';
import { UserError } from '$lib/core/errors';
import { sqlite } from '$lib/core/runtime';
import { getAppSettings } from '$lib/core/settings/service';
import { getToday } from '$lib/core/workouts/service';
import { ensureMobileReady } from './sqlite';

export const OPENROUTER_ORIGIN = 'https://openrouter.ai';
const MAX_ROWS = 200;
const MAX_TOOL_STEPS = 10;
const MAX_MESSAGES = 200;
const CATALOG_TIMEOUT_MS = 20_000;
const MODEL_TEST_TIMEOUT_MS = 45_000;
const REQUEST_TIMEOUT_MS = 120_000;
const HIDDEN = /\b(ai_settings|sqlite_dbpage|__drizzle_migrations)\b/i;

const DATA_NOTES = `Data conventions (important for correct numbers):
- Weights are integer grams (columns ending _g): divide by 1000 for kg. Lengths ending _mm are millimetres.
- Timestamps are Unix epoch milliseconds. In SQL use datetime(col / 1000, 'unixepoch', 'localtime').
- Macros ending _x10 and rpe_x10 are stored times ten: divide by 10.
- Booleans are 0/1 integers.
- Training plans: training_plans (status active, draft, archived) → training_plan_days → planned_exercises → planned_sets.
- Workouts: workout_sessions (status active, completed, abandoned) → workout_session_exercises → workout_sets.
  workout_sessions.kind is 'gym' for a day of the training plan or 'home' for exercises done at home on an off-gym day (no plan or plan day; not part of the coach's program).
  workout_sets.display_weight_g is the weight as entered (per hand for dumbbells); type 'warmup' sets do not count for records.
  For assisted exercises (load_type 'bodyweight_assisted'), display_weight_g and assistance_weight_g are the counterweight that helps: less is stronger, there is no 1RM and they add no volume.
- exercises.measure is 'reps' or 'duration'. Timed exercises (planks, hangs, stretches, cardio) store workout_sets.duration_seconds with reps NULL, and planned_sets.target_duration_seconds instead of min_reps/max_reps.
  A set done in pieces has workout_sets.bouts_json (e.g. [10,10,10]: a 30 s hang done as three 10 s hangs, or [5,3,2] reps with pauses); reps/duration_seconds hold the total. Treat such a set as below the prescription, not as an unbroken one.
- workout_sessions: satisfaction (1 rough … 5 great) and reflection are the owner's own rating and notes when finishing; warmup_started_at/warmup_ended_at time the warm-up (ended without a start = skipped).
- workout_session_exercises with planned_exercise_id NULL were added on the day (not in the plan). continued_from_id marks an exercise switched to mid-way (e.g. push-ups too hard → incline push-ups); the earlier row keeps its sets.
- exercises holds the whole library (~900 movements); find one with name LIKE '%bench%'. exercise_muscles links muscles with role and contribution.
- Body: body_weight_entries, body_measurements, body_phases, progress_photos. Goals: goals (type 'reps' goals on timed exercises have unit 's' and target_value in seconds). Nutrition: foods, nutrition_entries, nutrition_targets, saved_meals.`;

function ensureDirectConnection(config: Pick<AiConfig, 'proxyEnabled'>) {
	if (config.proxyEnabled) {
		throw new UserError(
			'In the mobile app, OpenRouter uses your phone’s connection or active VPN directly. Turn off SOCKS5 proxy.'
		);
	}
}

const guardedFetch: typeof fetch = async (input, init) => {
	const url = input instanceof Request ? input.url : String(input);
	if (new URL(url).origin !== OPENROUTER_ORIGIN) {
		throw new Error('Unexpected provider host.');
	}
	return fetch(url, {
		...init,
		redirect: 'error',
		signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS)
	});
};

function stripLeadingComments(sql: string): string {
	let text = sql.trim();
	while (text.startsWith('--') || text.startsWith('/*')) {
		if (text.startsWith('--')) {
			const end = text.indexOf('\n');
			text = end === -1 ? '' : text.slice(end + 1).trim();
		} else {
			const end = text.indexOf('*/');
			if (end === -1) break;
			text = text.slice(end + 2).trim();
		}
	}
	return text;
}

export function runMobileReadOnlyQuery(sql: string): {
	rows: Record<string, unknown>[];
	rowCount: number;
	truncated: boolean;
} {
	const statement = sql.trim().replace(/;\s*$/, '');
	if (!statement) throw new Error('Enter a SELECT query.');
	if (HIDDEN.test(statement)) {
		throw new Error('That table is not available to the assistant.');
	}
	if (statement.includes(';')) {
		throw new Error('Only a single SELECT statement is allowed.');
	}
	const head = stripLeadingComments(statement);
	if (!/^(select|with|explain)\b/i.test(head)) {
		throw new Error('Only read-only SELECT queries are allowed.');
	}
	sqlite.pragma('query_only = ON');
	try {
		const allRows = sqlite.prepare(statement).all() as Record<string, unknown>[];
		const truncated = allRows.length > MAX_ROWS;
		const rows = truncated ? allRows.slice(0, MAX_ROWS) : allRows;
		return { rows, rowCount: rows.length, truncated };
	} finally {
		sqlite.pragma('query_only = OFF');
	}
}

export function describeMobileSchema(): string {
	const tables = sqlite
		.prepare(
			`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
		)
		.all() as { name: string }[];
	return tables
		.filter((table) => !HIDDEN.test(table.name))
		.map((table) => {
			const columns = sqlite.prepare(`PRAGMA table_info("${table.name}")`).all() as {
				name: string;
				type: string;
			}[];
			return `${table.name}(${columns.map((column) => `${column.name} ${String(column.type).toLowerCase()}`).join(', ')})`;
		})
		.join('\n');
}

function systemPrompt(timezone: string) {
	const now = new Date();
	return `You are the coaching assistant inside Ascend, a personal training log used by one person.
You can read all of their data through the tools. Base every number on their data; if something was never logged, say so rather than guessing.
You may explain and suggest, but their coach writes the program, and you never diagnose pain or injuries: suggest a professional when health comes up.

Reply in the language the user writes in. Keep answers short and concrete, in plain text: short paragraphs and "-" lists, no markdown tables or headings. Use kg.

Now: ${now.toISOString()} (the owner's timezone setting is ${timezone}).

${DATA_NOTES}

Database schema (SQLite):
${describeMobileSchema()}`;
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
				return runMobileReadOnlyQuery(sql);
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

type OpenRouterModel = {
	id: string;
	name: string;
	context_length: number;
	pricing: { prompt: string; completion: string };
	architecture?: { output_modalities?: string[] };
	supported_parameters?: string[];
};

export function describeMobileNetworkError(error: unknown, config: AiConfig) {
	if (APICallError.isInstance(error)) {
		if (error.statusCode === 401) return 'OpenRouter rejected the API key.';
		if (error.statusCode === 402) return 'The OpenRouter account has no credit left.';
		if (error.statusCode === 404) return `OpenRouter does not offer ${config.model} any more.`;
	}
	const message = error instanceof Error ? error.message : String(error);
	if (/timeout|timed out|aborted/i.test(message)) {
		return 'Timed out reaching OpenRouter.';
	}
	if (/fetch failed|failed to fetch/i.test(message)) {
		return 'Could not reach OpenRouter directly. Check your connection or VPN.';
	}
	return message;
}

export async function listMobileModels(config: AiConfig): Promise<CatalogModel[]> {
	ensureDirectConnection(config);
	const response = await guardedFetch(`${OPENROUTER_ORIGIN}/api/v1/models`, {
		signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS)
	});
	if (!response.ok) throw new Error(`OpenRouter model list returned HTTP ${response.status}.`);
	const body = (await response.json()) as { data: OpenRouterModel[] };
	return body.data
		.filter(
			(model) =>
				!model.architecture?.output_modalities ||
				model.architecture.output_modalities.includes('text')
		)
		.map((model) => ({
			id: model.id,
			name: model.name,
			context: model.context_length,
			input: Number(model.pricing.prompt) * 1e6,
			output: Number(model.pricing.completion) * 1e6,
			tools: model.supported_parameters?.includes('tools') ?? false
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}

export async function testMobileModel(config: AiConfig): Promise<string> {
	ensureDirectConnection(config);
	if (!config.apiKey) throw new UserError('Enter an OpenRouter API key first.');
	if (!config.model) throw new UserError('Choose a model first.');
	const started = Date.now();
	const response = await guardedFetch(`${OPENROUTER_ORIGIN}/api/v1/chat/completions`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({
			model: config.model,
			messages: [{ role: 'user', content: 'Reply with OK.' }],
			max_tokens: 16
		}),
		signal: AbortSignal.timeout(MODEL_TEST_TIMEOUT_MS)
	});
	if (!response.ok) {
		const reason = await response
			.json()
			.then((body: { error?: { message?: string } }) => body.error?.message)
			.catch(() => undefined);
		if (response.status === 401) throw new UserError('OpenRouter rejected the API key.');
		if (response.status === 402) throw new UserError('The OpenRouter account has no credit left.');
		throw new UserError(
			`OpenRouter returned HTTP ${response.status}${reason ? `: ${reason}` : '.'}`
		);
	}
	await response.json();
	return `${config.model} responded directly in ${Date.now() - started} ms.`;
}

function jsonError(status: number, message: string): Response {
	return new Response(JSON.stringify({ message }), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

export const mobileAssistantFetch: typeof fetch = async (_input, init) => {
	await ensureMobileReady();
	const config = getAiConfig();
	if (config.proxyEnabled) {
		return jsonError(
			400,
			'In the mobile app, OpenRouter uses your phone’s connection or active VPN directly. Turn off SOCKS5 proxy.'
		);
	}
	if (!config.apiKey || !config.model) {
		return jsonError(400, 'Add an OpenRouter API key and choose a model in Settings first.');
	}
	const rawBody = typeof init?.body === 'string' ? init.body : '';
	const body = rawBody ? (JSON.parse(rawBody) as { messages?: unknown }) : null;
	if (!Array.isArray(body?.messages) || body.messages.length > MAX_MESSAGES) {
		return jsonError(400, 'Invalid chat request.');
	}
	let messages: UIMessage[];
	try {
		messages = await validateUIMessages({ messages: body.messages });
	} catch {
		return jsonError(400, 'Invalid chat messages.');
	}
	const { timezone } = await getAppSettings();
	const openrouter = createOpenRouter({ apiKey: config.apiKey, fetch: guardedFetch });
	const result = streamText({
		model: openrouter(config.model),
		system: systemPrompt(timezone),
		messages: await convertToModelMessages(messages, { tools }),
		tools,
		stopWhen: isStepCount(MAX_TOOL_STEPS),
		abortSignal: init?.signal ?? undefined
	});
	return result.toUIMessageStreamResponse({
		onError: (error) => describeMobileNetworkError(error, config)
	});
};
