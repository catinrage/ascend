import { z } from 'zod';
import { exportBackup } from '$lib/core/backup/service';
import { getWeightHistory, logBodyWeight } from '$lib/core/body/service';
import {
	createExercise,
	getExerciseDetail,
	listExerciseSummaries,
	setExerciseLoadType,
	setExerciseMeasure,
	setExerciseUnilateral
} from '$lib/core/library/service';
import { getCoreRuntime } from '$lib/core/runtime';
import {
	activatePlan,
	addPlanDay,
	addPlanExercise,
	archivePlan,
	createPlan,
	getPlanEditor,
	listPlanSummaries,
	removePlanDay,
	removePlannedExercise,
	updatePlan,
	updatePlanDay,
	updatePlannedExercise
} from '$lib/core/training/plans';
import { getActivePlanSchedule, saveActivePlanSchedule } from '$lib/core/training/service';
import {
	addWorkoutExercise,
	cancelActiveWorkout,
	removeWorkoutExercise,
	substituteWorkoutExercise,
	updateWarmup
} from '$lib/core/workouts/flow';
import {
	deleteLatestWorkoutSet,
	finishActiveWorkout,
	getActiveWorkoutDetail,
	getExerciseProgress,
	getPracticedExercises,
	getWorkoutHistory,
	getWorkoutSessionDetail,
	logWorkoutSet,
	setWorkoutExerciseSkipped,
	startHomeWorkout,
	startWorkout,
	updateActiveWorkoutSession,
	updateWorkoutSet
} from '$lib/core/workouts/service';
import { errorMessage } from '$lib/errors';
import {
	createExerciseSchema,
	setExerciseLoadTypeSchema,
	setExerciseMeasureSchema,
	setExerciseUnilateralSchema
} from '$lib/schemas/library';
import {
	addPlanDaySchema,
	addPlanExerciseSchema,
	addWorkoutExerciseSchema,
	cancelWorkoutSchema,
	createPlanSchema,
	finishWorkoutSchema,
	logWorkoutSetSchema,
	removeWorkoutExerciseSchema,
	savePlanScheduleSchema,
	setWorkoutExerciseSkippedSchema,
	startHomeWorkoutSchema,
	startWorkoutSchema,
	substituteWorkoutExerciseSchema,
	updatePlanDaySchema,
	updatePlannedExerciseSchema,
	updatePlanSchema,
	updateWorkoutSessionSchema,
	updateWorkoutSetSchema,
	warmupActionSchema
} from '$lib/schemas/training';

const SUPPORTED_PROTOCOLS = ['2025-03-26', '2024-11-05'] as const;
const DEFAULT_PROTOCOL = '2025-03-26';
const DEFAULT_SQL_LIMIT = 200;
const MAX_SQL_LIMIT = 500;

export interface McpToolDefinition {
	name: string;
	description: string;
	inputSchema: Record<string, unknown>;
}

export interface McpHttpResponse {
	status: number;
	contentType: string;
	body: string;
}

export interface McpHandlerOptions {
	appVersion?: string;
	flush?: () => Promise<void>;
	onMutated?: () => void | Promise<void>;
}

type JsonRpcId = string | number | null;

type JsonRpcRequest = {
	jsonrpc?: string;
	id?: JsonRpcId;
	method?: string;
	params?: Record<string, unknown>;
};

export const MCP_TOOLS: McpToolDefinition[] = [
	{
		name: 'ascend_status',
		description:
			'Returns app version, active training plan summary, whether a workout is in progress, practiced exercise count, and recent workout counts.',
		inputSchema: { type: 'object', properties: {}, additionalProperties: false }
	},
	{
		name: 'ascend_query_sql',
		description:
			'Runs a read-only SQLite query (SELECT, WITH, or EXPLAIN) against the on-device Ascend database. Mutations and multi-statement queries are rejected.',
		inputSchema: {
			type: 'object',
			properties: {
				sql: { type: 'string', description: 'Read-only SQL statement (SELECT, WITH, or EXPLAIN).' },
				params: {
					type: 'array',
					description: 'Optional positional parameters bound to ? placeholders.',
					items: {}
				},
				limit: {
					type: 'number',
					description: 'Maximum rows to return (default 200, max 500).'
				}
			},
			required: ['sql'],
			additionalProperties: false
		}
	},
	{
		name: 'ascend_list_exercises',
		description:
			'Searches the exercise library or returns full details for a specific exercise id.',
		inputSchema: {
			type: 'object',
			properties: {
				id: { type: 'string', description: 'Optional exercise UUID to inspect in detail.' },
				query: { type: 'string', description: 'Optional case-insensitive name or muscle filter.' },
				loadType: { type: 'string', description: 'Optional loadType filter.' },
				limit: { type: 'number', description: 'Max results to return (default 50, max 200).' }
			},
			additionalProperties: false
		}
	},
	{
		name: 'ascend_get_exercise_progress',
		description:
			'Returns practiced exercises directory (when exerciseId is omitted) or complete session-by-session set history and metrics for one exercise.',
		inputSchema: {
			type: 'object',
			properties: {
				exerciseId: {
					type: 'string',
					description: 'Optional exercise UUID. Omit to list all practiced exercises.'
				}
			},
			additionalProperties: false
		}
	},
	{
		name: 'ascend_configure_exercise',
		description:
			'Creates a custom exercise or updates loadType, measure (reps/duration), or unilateral flag on an existing exercise.',
		inputSchema: {
			type: 'object',
			properties: {
				action: {
					type: 'string',
					enum: ['create', 'set_load_type', 'set_measure', 'set_unilateral']
				},
				data: { type: 'object', description: 'Payload matching the chosen action.' }
			},
			required: ['action', 'data'],
			additionalProperties: false
		}
	},
	{
		name: 'ascend_get_plans',
		description:
			'Lists all training plans, gets the active weekly schedule, or returns the full editor tree for a specific planId.',
		inputSchema: {
			type: 'object',
			properties: {
				planId: { type: 'string', description: 'Optional plan UUID to load full days/exercises.' },
				includeSchedule: {
					type: 'boolean',
					description: 'When true, includes the active weekly schedule.'
				}
			},
			additionalProperties: false
		}
	},
	{
		name: 'ascend_manage_plan',
		description:
			'Creates, updates, activates, or archives training plans, days, planned exercises, and weekly schedules.',
		inputSchema: {
			type: 'object',
			properties: {
				action: {
					type: 'string',
					enum: [
						'create_plan',
						'update_plan',
						'activate_plan',
						'archive_plan',
						'add_day',
						'update_day',
						'remove_day',
						'add_exercise',
						'update_exercise',
						'remove_exercise',
						'save_schedule'
					]
				},
				data: { type: 'object', description: 'Arguments for the selected plan action.' }
			},
			required: ['action', 'data'],
			additionalProperties: false
		}
	},
	{
		name: 'ascend_get_workouts',
		description: 'Lists recent completed workouts or returns full details for a single sessionId.',
		inputSchema: {
			type: 'object',
			properties: {
				sessionId: { type: 'string', description: 'Optional workout session UUID.' },
				limit: { type: 'number', description: 'Max workouts to list (default 20, max 100).' }
			},
			additionalProperties: false
		}
	},
	{
		name: 'ascend_active_workout',
		description:
			'Inspects or controls the live active workout (start gym/home, warm-up, add/remove/skip/substitute exercise, log/update/delete set including per-set loadType for bodyweight/added/assisted, readiness, finish, or cancel).',
		inputSchema: {
			type: 'object',
			properties: {
				action: {
					type: 'string',
					enum: [
						'get',
						'start',
						'start_home',
						'warmup',
						'add_exercise',
						'remove_exercise',
						'skip_exercise',
						'substitute_exercise',
						'log_set',
						'update_set',
						'delete_latest_set',
						'update_session',
						'finish',
						'cancel'
					]
				},
				data: { type: 'object', description: 'Optional payload for the action.' }
			},
			required: ['action'],
			additionalProperties: false
		}
	},
	{
		name: 'ascend_export_backup',
		description: 'Exports the full Ascend database backup envelope (JSON).',
		inputSchema: { type: 'object', properties: {}, additionalProperties: false }
	},
	{
		name: 'ascend_log_body_weight',
		description: 'Logs a body weight weigh-in or lists recent body weight entries.',
		inputSchema: {
			type: 'object',
			properties: {
				action: {
					type: 'string',
					enum: ['log', 'history'],
					description: 'Defaults to "log" when weightG is provided, otherwise "history".'
				},
				weightG: { type: 'number', description: 'Body weight in grams (e.g. 78500 for 78.5 kg).' },
				measuredAt: { type: 'number', description: 'Optional epoch ms timestamp.' },
				condition: { type: 'string', description: 'Optional condition tag.' },
				notes: { type: 'string', description: 'Optional note.' },
				limit: { type: 'number', description: 'Max history entries (default 30, max 200).' }
			},
			additionalProperties: false
		}
	}
];

export interface McpAgentPromptInput {
	primaryUrl: string;
	urls: string[];
	port: number;
	token: string;
	running: boolean;
	appVersion?: string;
}

export function buildMcpConfigObject(url: string, token: string) {
	return {
		mcpServers: {
			ascend: {
				type: 'http',
				url,
				headers: {
					Authorization: `Bearer ${token}`
				}
			}
		}
	};
}

function deriveHealthUrl(primaryUrl: string, port: number): string {
	try {
		const parsed = new URL(primaryUrl);
		return `${parsed.protocol}//${parsed.host}/health`;
	} catch {
		return `http://<phone-ip>:${port}/health`;
	}
}

export function buildMcpAgentPrompt(input: McpAgentPromptInput): string {
	const healthUrl = deriveHealthUrl(input.primaryUrl, input.port);
	const urlWithToken = `${input.primaryUrl}?token=${encodeURIComponent(input.token)}`;
	const configJson = JSON.stringify(buildMcpConfigObject(input.primaryUrl, input.token), null, 2);
	const alternateUrls = input.urls.filter((url) => url !== input.primaryUrl);
	const stateLine = input.running
		? 'Running (ready on local Wi-Fi/LAN)'
		: 'Not running yet — ask me to enable it in Ascend → More → Settings → Local MCP server if unreachable';

	const lines = [
		"Connect to my Ascend Android app's live on-device MCP server over our local Wi-Fi/LAN using the details below. Register or configure the MCP server if your environment supports MCP configuration, and verify the connection by calling `ascend_status` (or `GET /health` + `POST /mcp`).",
		'',
		'## Connection Details',
		'- **Server name:** `ascend`',
		`- **Status when copied:** ${stateLine}`,
		'- **Transport:** Streamable HTTP (`POST` JSON-RPC 2.0; protocol versions `2025-03-26` and `2024-11-05`)',
		`- **MCP Endpoint URL:** \`${input.primaryUrl}\``
	];
	if (alternateUrls.length > 0) {
		lines.push(`- **Alternate LAN URLs:** ${alternateUrls.map((url) => `\`${url}\``).join(', ')}`);
	}
	lines.push(
		`- **Health check URL (no auth):** \`${healthUrl}\``,
		`- **Bearer token:** \`${input.token}\``,
		`- **Header:** \`Authorization: Bearer ${input.token}\``,
		`- **Query-token fallback URL (if headers are unsupported):** \`${urlWithToken}\``
	);
	if (input.appVersion) {
		lines.push(`- **App version:** \`${input.appVersion}\``);
	}
	lines.push(
		'',
		'## MCP Config JSON',
		'```json',
		configJson,
		'```',
		'',
		'## Quick CLI / Verification Commands',
		'```bash',
		`# Health check (should return {"ok":true,...})`,
		`curl -fsS "${healthUrl}"`,
		'',
		'# Claude Code / compatible CLI registration',
		`claude mcp add --transport http ascend "${input.primaryUrl}" --header "Authorization: Bearer ${input.token}"`,
		'```',
		'',
		'## Available Tools',
		...MCP_TOOLS.map((tool) => `- **${tool.name}**: ${tool.description}`)
	);
	return lines.join('\n');
}

function stripLeadingSqlComments(sql: string): string {
	let text = sql.trimStart();
	while (text.length > 0) {
		if (text.startsWith('--')) {
			const nl = text.indexOf('\n');
			text = nl === -1 ? '' : text.slice(nl + 1).trimStart();
		} else if (text.startsWith('/*')) {
			const end = text.indexOf('*/');
			if (end === -1) return '';
			text = text.slice(end + 2).trimStart();
		} else {
			break;
		}
	}
	return text;
}

function hasSecondSqlStatement(sql: string): boolean {
	let inSingle = false;
	let inDouble = false;
	let inLineComment = false;
	let inBlockComment = false;
	for (let i = 0; i < sql.length; i++) {
		const ch = sql[i];
		const next = sql[i + 1];
		if (inLineComment) {
			if (ch === '\n') inLineComment = false;
			continue;
		}
		if (inBlockComment) {
			if (ch === '*' && next === '/') {
				inBlockComment = false;
				i++;
			}
			continue;
		}
		if (inSingle) {
			if (ch === "'" && next === "'") {
				i++;
			} else if (ch === "'") {
				inSingle = false;
			}
			continue;
		}
		if (inDouble) {
			if (ch === '"' && next === '"') {
				i++;
			} else if (ch === '"') {
				inDouble = false;
			}
			continue;
		}
		if (ch === '-' && next === '-') {
			inLineComment = true;
			i++;
		} else if (ch === '/' && next === '*') {
			inBlockComment = true;
			i++;
		} else if (ch === "'") {
			inSingle = true;
		} else if (ch === '"') {
			inDouble = true;
		} else if (ch === ';') {
			const tail = stripLeadingSqlComments(sql.slice(i + 1));
			if (tail.length > 0) return true;
		}
	}
	return false;
}

export function assertReadOnlySql(rawSql: string): string {
	const trimmed = rawSql.trim();
	if (!trimmed) throw new Error('SQL query cannot be empty.');
	if (hasSecondSqlStatement(trimmed)) {
		throw new Error('Only a single read-only SQL statement is allowed.');
	}
	const withoutComments = stripLeadingSqlComments(trimmed);
	const firstWord = withoutComments.split(/\s+/)[0]?.toUpperCase() ?? '';
	if (firstWord !== 'SELECT' && firstWord !== 'WITH' && firstWord !== 'EXPLAIN') {
		throw new Error(
			'Only read-only SELECT, WITH, or EXPLAIN queries are permitted by ascend_query_sql.'
		);
	}
	return trimmed.replace(/;\s*$/, '');
}

const logBodyWeightArgsSchema = z.object({
	action: z.enum(['log', 'history']).optional(),
	weightG: z.number().int().positive().max(500_000).optional(),
	measuredAt: z.number().int().positive().optional(),
	condition: z.string().trim().max(100).optional(),
	notes: z.string().trim().max(500).optional(),
	limit: z.number().int().min(1).max(200).optional()
});

const planIdOnlySchema = z.object({ id: z.uuid() });
const deleteLatestSetArgsSchema = z.object({
	id: z.uuid(),
	sessionId: z.uuid().optional(),
	allowMissing: z.boolean().optional()
});

async function runTool(
	name: string,
	args: Record<string, unknown>,
	options: McpHandlerOptions
): Promise<{ result: unknown; mutated: boolean }> {
	switch (name) {
		case 'ascend_status': {
			const [plans, active, recentWorkouts, practiced] = await Promise.all([
				listPlanSummaries(),
				getActiveWorkoutDetail(),
				getWorkoutHistory(5),
				getPracticedExercises()
			]);
			const activePlan = plans.find((plan) => plan.status === 'active') ?? null;
			return {
				mutated: false,
				result: {
					appVersion: options.appVersion ?? 'unknown',
					activePlan: activePlan
						? {
								id: activePlan.id,
								name: activePlan.name,
								dayCount: activePlan.dayCount,
								scheduleMode: activePlan.scheduleMode
							}
						: null,
					planCount: plans.length,
					activeWorkout: active
						? {
								id: active.id,
								kind: active.kind,
								startedAt: active.startedAt,
								planName: active.planName,
								dayName: active.dayName,
								exerciseCount: active.exercises.length,
								setCount: active.exercises.reduce((sum, e) => sum + e.sets.length, 0)
							}
						: null,
					practicedExerciseCount: practiced.length,
					recentWorkoutCount: recentWorkouts.length,
					lastWorkoutAt: recentWorkouts[0]?.endedAt ?? recentWorkouts[0]?.startedAt ?? null
				}
			};
		}

		case 'ascend_query_sql': {
			const sqlRaw = typeof args.sql === 'string' ? args.sql : '';
			const sql = assertReadOnlySql(sqlRaw);
			const params = Array.isArray(args.params) ? args.params : [];
			const requestedLimit =
				typeof args.limit === 'number' && Number.isFinite(args.limit)
					? Math.trunc(args.limit)
					: DEFAULT_SQL_LIMIT;
			const limit = Math.max(1, Math.min(MAX_SQL_LIMIT, requestedLimit));
			const { sqlite } = getCoreRuntime();
			sqlite.pragma('query_only = ON');
			try {
				const rows = sqlite.prepare(sql).all(...params);
				return {
					mutated: false,
					result: {
						rowCount: rows.length,
						truncated: rows.length > limit,
						rows: rows.slice(0, limit)
					}
				};
			} finally {
				sqlite.pragma('query_only = OFF');
			}
		}

		case 'ascend_list_exercises': {
			if (typeof args.id === 'string' && args.id.trim()) {
				const detail = getExerciseDetail(args.id.trim());
				if (!detail) throw new Error('Exercise not found.');
				return { mutated: false, result: detail };
			}
			const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
			const loadType = typeof args.loadType === 'string' ? args.loadType.trim() : '';
			const limit = Math.max(
				1,
				Math.min(200, typeof args.limit === 'number' ? Math.trunc(args.limit) : 50)
			);
			const all = listExerciseSummaries();
			const filtered = all.filter((item) => {
				if (loadType && item.loadType !== loadType) return false;
				if (!query) return true;
				return (
					item.name.toLowerCase().includes(query) ||
					item.primaryMuscles.some((m) => m.toLowerCase().includes(query)) ||
					item.secondaryMuscles.some((m) => m.toLowerCase().includes(query))
				);
			});
			return {
				mutated: false,
				result: {
					totalMatched: filtered.length,
					exercises: filtered.slice(0, limit)
				}
			};
		}

		case 'ascend_get_exercise_progress': {
			if (typeof args.exerciseId === 'string' && args.exerciseId.trim()) {
				const progress = await getExerciseProgress(args.exerciseId.trim());
				if (!progress) throw new Error('Exercise not found.');
				return { mutated: false, result: progress };
			}
			const practiced = await getPracticedExercises();
			return { mutated: false, result: { exercises: practiced } };
		}

		case 'ascend_configure_exercise': {
			const action = String(args.action ?? '');
			const data = (args.data ?? {}) as Record<string, unknown>;
			switch (action) {
				case 'create':
					return {
						mutated: true,
						result: await createExercise(createExerciseSchema.parse(data))
					};
				case 'set_load_type':
					return {
						mutated: true,
						result: await setExerciseLoadType(setExerciseLoadTypeSchema.parse(data))
					};
				case 'set_measure':
					return {
						mutated: true,
						result: await setExerciseMeasure(setExerciseMeasureSchema.parse(data))
					};
				case 'set_unilateral':
					return {
						mutated: true,
						result: await setExerciseUnilateral(setExerciseUnilateralSchema.parse(data))
					};
				default:
					throw new Error(`Unsupported configure_exercise action: ${action}`);
			}
		}

		case 'ascend_get_plans': {
			if (typeof args.planId === 'string' && args.planId.trim()) {
				const editor = await getPlanEditor(args.planId.trim());
				if (!editor) throw new Error('Plan not found.');
				return { mutated: false, result: editor };
			}
			const plans = await listPlanSummaries();
			const schedule = args.includeSchedule ? await getActivePlanSchedule() : undefined;
			return {
				mutated: false,
				result: schedule === undefined ? { plans } : { plans, schedule }
			};
		}

		case 'ascend_manage_plan': {
			const action = String(args.action ?? '');
			const data = (args.data ?? {}) as Record<string, unknown>;
			switch (action) {
				case 'create_plan':
					return { mutated: true, result: await createPlan(createPlanSchema.parse(data)) };
				case 'update_plan':
					return { mutated: true, result: await updatePlan(updatePlanSchema.parse(data)) };
				case 'activate_plan':
					return {
						mutated: true,
						result: await activatePlan(planIdOnlySchema.parse(data).id)
					};
				case 'archive_plan':
					return {
						mutated: true,
						result: await archivePlan(planIdOnlySchema.parse(data).id)
					};
				case 'add_day':
					return { mutated: true, result: await addPlanDay(addPlanDaySchema.parse(data)) };
				case 'update_day':
					return { mutated: true, result: await updatePlanDay(updatePlanDaySchema.parse(data)) };
				case 'remove_day':
					return {
						mutated: true,
						result: await removePlanDay(planIdOnlySchema.parse(data).id)
					};
				case 'add_exercise':
					return {
						mutated: true,
						result: await addPlanExercise(addPlanExerciseSchema.parse(data))
					};
				case 'update_exercise':
					return {
						mutated: true,
						result: await updatePlannedExercise(updatePlannedExerciseSchema.parse(data))
					};
				case 'remove_exercise':
					return {
						mutated: true,
						result: await removePlannedExercise(planIdOnlySchema.parse(data).id)
					};
				case 'save_schedule':
					return {
						mutated: true,
						result: await saveActivePlanSchedule(savePlanScheduleSchema.parse(data))
					};
				default:
					throw new Error(`Unsupported manage_plan action: ${action}`);
			}
		}

		case 'ascend_get_workouts': {
			if (typeof args.sessionId === 'string' && args.sessionId.trim()) {
				const detail = await getWorkoutSessionDetail(args.sessionId.trim());
				if (!detail) throw new Error('Workout session not found.');
				return { mutated: false, result: detail };
			}
			const limit = Math.max(
				1,
				Math.min(100, typeof args.limit === 'number' ? Math.trunc(args.limit) : 20)
			);
			return { mutated: false, result: { workouts: await getWorkoutHistory(limit) } };
		}

		case 'ascend_active_workout': {
			const action = String(args.action ?? 'get');
			const data = (args.data ?? {}) as Record<string, unknown>;
			switch (action) {
				case 'get':
					return { mutated: false, result: { activeWorkout: await getActiveWorkoutDetail() } };
				case 'start':
					return {
						mutated: true,
						result: await startWorkout(startWorkoutSchema.parse(data))
					};
				case 'start_home':
					return {
						mutated: true,
						result: await startHomeWorkout(startHomeWorkoutSchema.parse(data))
					};
				case 'warmup':
					return {
						mutated: true,
						result: await updateWarmup(warmupActionSchema.parse(data))
					};
				case 'add_exercise':
					return {
						mutated: true,
						result: await addWorkoutExercise(addWorkoutExerciseSchema.parse(data))
					};
				case 'remove_exercise':
					return {
						mutated: true,
						result: await removeWorkoutExercise(removeWorkoutExerciseSchema.parse(data))
					};
				case 'skip_exercise':
					return {
						mutated: true,
						result: await setWorkoutExerciseSkipped(setWorkoutExerciseSkippedSchema.parse(data))
					};
				case 'substitute_exercise':
					return {
						mutated: true,
						result: await substituteWorkoutExercise(substituteWorkoutExerciseSchema.parse(data))
					};
				case 'log_set': {
					const payload = typeof data.id === 'string' ? data : { id: crypto.randomUUID(), ...data };
					return {
						mutated: true,
						result: await logWorkoutSet(logWorkoutSetSchema.parse(payload))
					};
				}
				case 'update_set':
					return {
						mutated: true,
						result: await updateWorkoutSet(updateWorkoutSetSchema.parse(data))
					};
				case 'delete_latest_set': {
					const parsed = deleteLatestSetArgsSchema.parse(data);
					return {
						mutated: true,
						result: await deleteLatestWorkoutSet(parsed.id, {
							sessionId: parsed.sessionId,
							allowMissing: parsed.allowMissing
						})
					};
				}
				case 'update_session':
					return {
						mutated: true,
						result: await updateActiveWorkoutSession(updateWorkoutSessionSchema.parse(data))
					};
				case 'finish':
					return {
						mutated: true,
						result: await finishActiveWorkout(finishWorkoutSchema.parse(data))
					};
				case 'cancel':
					return {
						mutated: true,
						result: await cancelActiveWorkout(cancelWorkoutSchema.parse(data))
					};
				default:
					throw new Error(`Unsupported active_workout action: ${action}`);
			}
		}

		case 'ascend_export_backup':
			return { mutated: false, result: await exportBackup() };

		case 'ascend_log_body_weight': {
			const parsed = logBodyWeightArgsSchema.parse(args);
			const mode = parsed.action ?? (parsed.weightG !== undefined ? 'log' : 'history');
			if (mode === 'history') {
				const entries = await getWeightHistory(parsed.limit ?? 30);
				return { mutated: false, result: { entries } };
			}
			if (parsed.weightG === undefined) {
				throw new Error('weightG is required when action is "log".');
			}
			return {
				mutated: true,
				result: await logBodyWeight({
					weightG: parsed.weightG,
					measuredAt: parsed.measuredAt,
					condition: parsed.condition,
					notes: parsed.notes
				})
			};
		}

		default:
			throw Object.assign(new Error(`Unknown tool: ${name}`), { jsonRpcCode: -32602 });
	}
}

function jsonRpcError(id: JsonRpcId, code: number, message: string) {
	return { jsonrpc: '2.0', id, error: { code, message } };
}

async function handleSingleMessage(
	message: unknown,
	options: McpHandlerOptions
): Promise<Record<string, unknown> | null> {
	if (!message || typeof message !== 'object' || Array.isArray(message)) {
		return jsonRpcError(null, -32600, 'Invalid Request');
	}
	const req = message as JsonRpcRequest;
	const hasId = Object.prototype.hasOwnProperty.call(req, 'id');
	const id: JsonRpcId = req.id ?? null;
	const method = typeof req.method === 'string' ? req.method : '';
	if (!method) {
		return hasId ? jsonRpcError(id, -32600, 'Missing method') : null;
	}
	if (!hasId || method.startsWith('notifications/')) {
		return null;
	}

	const params =
		req.params && typeof req.params === 'object' && !Array.isArray(req.params) ? req.params : {};

	switch (method) {
		case 'initialize': {
			const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
			const protocolVersion = (SUPPORTED_PROTOCOLS as readonly string[]).includes(requested)
				? requested
				: DEFAULT_PROTOCOL;
			return {
				jsonrpc: '2.0',
				id,
				result: {
					protocolVersion,
					capabilities: { tools: {} },
					serverInfo: {
						name: 'ascend-mobile',
						version: options.appVersion ?? '0.4.0'
					}
				}
			};
		}

		case 'ping':
			return { jsonrpc: '2.0', id, result: {} };

		case 'tools/list':
			return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };

		case 'tools/call': {
			const toolName = typeof params.name === 'string' ? params.name : '';
			if (!toolName) {
				return jsonRpcError(id, -32602, 'Missing tool name.');
			}
			const rawArgs = params.arguments;
			const toolArgs =
				rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)
					? (rawArgs as Record<string, unknown>)
					: {};
			try {
				const { result, mutated } = await runTool(toolName, toolArgs, options);
				if (mutated) {
					await options.flush?.();
					await options.onMutated?.();
				}
				return {
					jsonrpc: '2.0',
					id,
					result: {
						content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
						isError: false
					}
				};
			} catch (error) {
				const rpcCode = (error as { jsonRpcCode?: number })?.jsonRpcCode;
				if (rpcCode === -32602) {
					return jsonRpcError(id, -32602, errorMessage(error, 'Invalid tool parameters.'));
				}
				return {
					jsonrpc: '2.0',
					id,
					result: {
						content: [{ type: 'text', text: errorMessage(error, 'Tool execution failed.') }],
						isError: true
					}
				};
			}
		}

		default:
			return jsonRpcError(id, -32601, `Method not found: ${method}`);
	}
}

export async function handleMcpHttpPost(
	rawBody: string,
	options: McpHandlerOptions = {}
): Promise<McpHttpResponse> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(rawBody);
	} catch {
		return {
			status: 400,
			contentType: 'application/json; charset=utf-8',
			body: JSON.stringify(jsonRpcError(null, -32700, 'Parse error'))
		};
	}

	if (Array.isArray(parsed)) {
		if (parsed.length === 0) {
			return {
				status: 400,
				contentType: 'application/json; charset=utf-8',
				body: JSON.stringify(jsonRpcError(null, -32600, 'Empty batch request'))
			};
		}
		const responses: Record<string, unknown>[] = [];
		for (const item of parsed) {
			const response = await handleSingleMessage(item, options);
			if (response) responses.push(response);
		}
		if (responses.length === 0) {
			return { status: 202, contentType: 'text/plain; charset=utf-8', body: '' };
		}
		return {
			status: 200,
			contentType: 'application/json; charset=utf-8',
			body: JSON.stringify(responses)
		};
	}

	const response = await handleSingleMessage(parsed, options);
	if (!response) {
		return { status: 202, contentType: 'text/plain; charset=utf-8', body: '' };
	}
	return {
		status: 200,
		contentType: 'application/json; charset=utf-8',
		body: JSON.stringify(response)
	};
}
