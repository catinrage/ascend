import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const directory = mkdtempSync(join(tmpdir(), 'ascend-ai-db-'));
let tool: typeof import('./database-tool');

beforeAll(async () => {
	process.env.DATABASE_URL = join(directory, 'ascend.db');
	const { initDatabase } = await import('$lib/server/db/migrate');
	await initDatabase();
	const { saveAiConfig } = await import('./settings');
	saveAiConfig({ apiKey: 'sk-or-secret', model: 'm', proxyUrl: '', proxyEnabled: false });
	tool = await import('./database-tool');
});

afterAll(() => {
	tool?.closeReadOnlyDatabase();
	rmSync(directory, { recursive: true, force: true });
});

describe('read-only database tool', () => {
	it('answers SELECT queries', () => {
		const result = tool.runReadOnlyQuery(
			"SELECT name, load_type FROM exercises WHERE name = 'Dumbbell Bench Press'"
		);
		expect(result).toEqual({
			rows: [{ name: 'Dumbbell Bench Press', load_type: 'dumbbell_per_hand' }],
			rowCount: 1,
			truncated: false
		});
	});

	it('caps large results', () => {
		const result = tool.runReadOnlyQuery('SELECT id FROM exercises');
		expect(result.rows).toHaveLength(tool.MAX_ROWS);
		expect(result.truncated).toBe(true);
	});

	it('refuses writes, multiple statements and the credentials table', () => {
		expect(() => tool.runReadOnlyQuery("DELETE FROM exercises WHERE name = 'Pushups'")).toThrow(
			/read-only/i
		);
		expect(() => tool.runReadOnlyQuery('SELECT 1; DELETE FROM exercises')).toThrow();
		expect(() => tool.runReadOnlyQuery('SELECT api_key FROM ai_settings')).toThrow(/not available/);
		expect(() => tool.runReadOnlyQuery('SELECT * FROM "AI_SETTINGS"')).toThrow(/not available/);
	});

	it('describes the schema without the credentials table', () => {
		const schema = tool.describeSchema();
		expect(schema).toContain('workout_sets(');
		expect(schema).toContain('display_weight_g');
		expect(schema).not.toContain('ai_settings');
	});
});
