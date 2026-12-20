import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
	assertReadOnlySql,
	buildMcpAgentPrompt,
	buildMcpConfigObject,
	handleMcpHttpPost,
	MCP_TOOLS
} from './mcp-handler';
import { ensureMobileReady, resetMobileDatabaseHandleForTests } from './sqlite';
import { clearMobileStorageForTests } from './storage';

const ASSISTED_DIP = '0db8e76f-b5ac-4ee0-917c-ce2d42371d60';

async function callRpc(
	body: unknown,
	options: Parameters<typeof handleMcpHttpPost>[1] = {}
): Promise<{ status: number; json: Record<string, unknown> | null }> {
	const res = await handleMcpHttpPost(JSON.stringify(body), options);
	return {
		status: res.status,
		json: res.body ? (JSON.parse(res.body) as Record<string, unknown>) : null
	};
}

async function callTool(
	name: string,
	args: Record<string, unknown> = {},
	options: Parameters<typeof handleMcpHttpPost>[1] = {}
) {
	const res = await callRpc(
		{
			jsonrpc: '2.0',
			id: 1,
			method: 'tools/call',
			params: { name, arguments: args }
		},
		options
	);
	expect(res.status).toBe(200);
	const rpcResult = res.json?.result as {
		content: { type: string; text: string }[];
		isError?: boolean;
	};
	return {
		isError: Boolean(rpcResult.isError),
		text: rpcResult.content[0]?.text ?? '',
		data: rpcResult.isError ? null : (JSON.parse(rpcResult.content[0]?.text ?? 'null') as unknown)
	};
}

describe('mobile MCP handler', () => {
	beforeAll(async () => {
		await clearMobileStorageForTests();
		resetMobileDatabaseHandleForTests();
		await ensureMobileReady();
	});

	afterAll(async () => {
		resetMobileDatabaseHandleForTests();
		await clearMobileStorageForTests();
	});

	it('handles initialize handshake, notifications, ping, and tools/list', async () => {
		const init = await callRpc(
			{
				jsonrpc: '2.0',
				id: 1,
				method: 'initialize',
				params: { protocolVersion: '2024-11-05' }
			},
			{ appVersion: '0.4.0' }
		);
		expect(init.status).toBe(200);
		expect(init.json?.result).toEqual({
			protocolVersion: '2024-11-05',
			capabilities: { tools: {} },
			serverInfo: { name: 'ascend-mobile', version: '0.4.0' }
		});

		const initFallback = await callRpc({
			jsonrpc: '2.0',
			id: 2,
			method: 'initialize',
			params: { protocolVersion: '2099-01-01' }
		});
		expect((initFallback.json?.result as { protocolVersion: string }).protocolVersion).toBe(
			'2025-03-26'
		);

		const notification = await callRpc({
			jsonrpc: '2.0',
			method: 'notifications/initialized'
		});
		expect(notification.status).toBe(202);
		expect(notification.json).toBeNull();

		const ping = await callRpc({ jsonrpc: '2.0', id: 3, method: 'ping' });
		expect(ping.status).toBe(200);
		expect(ping.json?.result).toEqual({});

		const list = await callRpc({ jsonrpc: '2.0', id: 4, method: 'tools/list' });
		expect(list.status).toBe(200);
		const tools = (list.json?.result as { tools: { name: string }[] }).tools;
		expect(tools.map((t) => t.name)).toEqual(MCP_TOOLS.map((t) => t.name));
		expect(tools.map((t) => t.name)).toContain('ascend_active_workout');
		expect(tools.map((t) => t.name)).toContain('ascend_query_sql');
	});

	it('enforces read-only SQL in ascend_query_sql', async () => {
		expect(() => assertReadOnlySql('DELETE FROM exercises')).toThrow(/read-only/i);
		expect(() => assertReadOnlySql('DROP TABLE exercises')).toThrow(/read-only/i);
		expect(() => assertReadOnlySql('SELECT 1; DELETE FROM exercises')).toThrow(/single/i);
		expect(assertReadOnlySql('  SELECT id FROM exercises LIMIT 1;  ')).toBe(
			'SELECT id FROM exercises LIMIT 1'
		);

		const bad = await callTool('ascend_query_sql', { sql: 'DELETE FROM exercises' });
		expect(bad.isError).toBe(true);
		expect(bad.text).toMatch(/read-only/i);

		const ok = await callTool('ascend_query_sql', {
			sql: 'SELECT COUNT(*) AS cnt FROM exercises'
		});
		expect(ok.isError).toBe(false);
		const data = ok.data as { rowCount: number; rows: { cnt: number }[] };
		expect(data.rowCount).toBe(1);
		expect(data.rows[0].cnt).toBeGreaterThan(800);
	});

	it('searches exercises and tracks mixed bodyweight, assisted, and weighted sets', async () => {
		const flush = vi.fn(async () => {});
		const onMutated = vi.fn();

		const search = await callTool('ascend_list_exercises', { query: 'Hyperextensions' }, { flush });
		expect(search.isError).toBe(false);
		expect(flush).not.toHaveBeenCalled();
		const matched = search.data as { exercises: { id: string; name: string }[] };
		const hyper = matched.exercises.find((e) => e.name.toLowerCase().includes('hyperextensions'));
		expect(hyper).toBeDefined();

		// Start home workout and add Hyperextensions
		const started = await callTool(
			'ascend_active_workout',
			{ action: 'start_home' },
			{ flush, onMutated }
		);
		expect(started.isError).toBe(false);
		expect(flush).toHaveBeenCalledTimes(1);
		expect(onMutated).toHaveBeenCalledTimes(1);

		const added = await callTool(
			'ascend_active_workout',
			{ action: 'add_exercise', data: { exerciseId: hyper!.id } },
			{ flush, onMutated }
		);
		expect(added.isError).toBe(false);
		const sessionExerciseId = (added.data as { id: string }).id;

		// Set 1: Bodyweight (0 kg)
		const set1 = await callTool(
			'ascend_active_workout',
			{
				action: 'log_set',
				data: {
					sessionExerciseId,
					reps: 15,
					displayWeightG: 0,
					type: 'working',
					loadType: 'bodyweight'
				}
			},
			{ flush, onMutated }
		);
		expect(set1.isError).toBe(false);

		// Set 2: Added weight (+10 kg)
		const set2 = await callTool(
			'ascend_active_workout',
			{
				action: 'log_set',
				data: {
					sessionExerciseId,
					reps: 12,
					displayWeightG: 10_000,
					type: 'working',
					loadType: 'bodyweight_plus_weight'
				}
			},
			{ flush, onMutated }
		);
		expect(set2.isError).toBe(false);
		expect((set2.data as { addedWeightG: number | null }).addedWeightG).toBe(10_000);

		// Set 3: Assisted (-20 kg) — must NOT contribute to volume
		const set3 = await callTool(
			'ascend_active_workout',
			{
				action: 'log_set',
				data: {
					sessionExerciseId,
					reps: 10,
					displayWeightG: 20_000,
					type: 'working',
					loadType: 'bodyweight_assisted'
				}
			},
			{ flush, onMutated }
		);
		expect(set3.isError).toBe(false);
		expect((set3.data as { assistanceWeightG: number | null }).assistanceWeightG).toBe(20_000);

		// Finish workout
		const finished = await callTool(
			'ascend_active_workout',
			{
				action: 'finish',
				data: {
					energyAfter: null,
					difficulty: null,
					painLevel: null,
					bodyWeightG: null
				}
			},
			{ flush, onMutated }
		);
		expect(finished.isError).toBe(false);
		const finishedId = (finished.data as { id: string }).id;

		// Volume should count ONLY set 2 (10 kg * 12 reps = 120_000 g), NOT set 3 (20 kg assisted).
		const detail = await callTool('ascend_get_workouts', { sessionId: finishedId });
		expect(detail.isError).toBe(false);
		expect((detail.data as { volumeG: number }).volumeG).toBe(120_000);

		// Exercise progress returns per-set loadType for all 3 mixed sets.
		const progress = await callTool('ascend_get_exercise_progress', { exerciseId: hyper!.id });
		expect(progress.isError).toBe(false);
		const sets = (
			progress.data as { sessions: { sets: { loadType: string; displayWeightG: number }[] }[] }
		).sessions[0].sets;
		expect(sets.map((s) => s.loadType)).toEqual([
			'bodyweight',
			'bodyweight_plus_weight',
			'bodyweight_assisted'
		]);

		// Verify catalog Assisted Dip Machine is also searchable.
		const dip = await callTool('ascend_list_exercises', { id: ASSISTED_DIP });
		expect(dip.isError).toBe(false);
		expect((dip.data as { loadType: string }).loadType).toBe('bodyweight_assisted');
	});

	it('builds a self-contained agent setup prompt with config JSON and tools', () => {
		const url = 'http://192.168.1.42:8765/mcp';
		const token = 'abcdef0123456789abcdef0123456789';
		const config = buildMcpConfigObject(url, token);
		expect(config.mcpServers.ascend).toEqual({
			type: 'http',
			url,
			headers: { Authorization: `Bearer ${token}` }
		});

		const prompt = buildMcpAgentPrompt({
			primaryUrl: url,
			urls: [url, 'http://10.0.0.9:8765/mcp'],
			port: 8765,
			token,
			running: true,
			appVersion: '0.4.0'
		});
		expect(prompt).toContain(url);
		expect(prompt).toContain('http://192.168.1.42:8765/health');
		expect(prompt).toContain('http://10.0.0.9:8765/mcp');
		expect(prompt).toContain(token);
		expect(prompt).toContain('ascend_status');
		expect(prompt).toContain('ascend_active_workout');
		expect(prompt).toContain('ascend_query_sql');
		expect(prompt).toContain('"mcpServers"');
	});
});
