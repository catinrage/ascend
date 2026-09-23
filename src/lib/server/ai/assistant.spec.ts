import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MockLanguageModelV4, simulateReadableStream } from 'ai/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const directory = mkdtempSync(join(tmpdir(), 'ascend-assistant-'));
let assistant: typeof import('./assistant');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	const body = await import('$lib/server/body/service');
	await body.logBodyWeight({ weightG: 82_400 });
	await body.logBodyWeight({ weightG: 81_900 });
	assistant = await import('./assistant');
});

afterAll(async () => {
	(await import('./database-tool')).closeReadOnlyDatabase();
	rmSync(directory, { recursive: true, force: true });
});

const usage = {
	inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
	outputTokens: { total: 5, text: 5, reasoning: 0 }
};

const stream = (parts: unknown[]) => ({
	stream: simulateReadableStream({ chunks: parts as never[] })
});

describe('assistant tool loop', () => {
	it("reads the owner's data with SQL, then answers from the result", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				stream([
					{
						type: 'tool-call',
						toolCallId: 'call-1',
						toolName: 'query_database',
						input: JSON.stringify({
							purpose: 'Checking weigh-ins',
							sql: 'SELECT COUNT(*) AS entries, MIN(weight_g) AS lightest_g FROM body_weight_entries'
						})
					},
					{ type: 'finish', finishReason: { unified: 'tool-calls', raw: 'tool_calls' }, usage }
				]),
				stream([
					{ type: 'text-start', id: 't1' },
					{ type: 'text-delta', id: 't1', delta: 'You logged 2 weigh-ins; lightest 81.9 kg.' },
					{ type: 'text-end', id: 't1' },
					{ type: 'finish', finishReason: { unified: 'stop', raw: 'stop' }, usage }
				])
			]
		});

		const result = assistant.runAssistant({
			model,
			messages: [{ role: 'user', content: 'How many times did I weigh in?' }],
			timezone: 'UTC'
		});

		expect(await result.text).toBe('You logged 2 weigh-ins; lightest 81.9 kg.');
		const [firstStep] = await result.steps;
		expect(firstStep.toolResults[0].output).toEqual({
			rows: [{ entries: 2, lightest_g: 81_900 }],
			rowCount: 1,
			truncated: false
		});
		// The model is told about the schema and the unit conventions.
		const system = JSON.stringify(model.doStreamCalls[0].prompt);
		expect(system).toContain('body_weight_entries(');
		expect(system).toContain('divide by 1000 for kg');
		expect(system).not.toContain('ai_settings');
	});
});
