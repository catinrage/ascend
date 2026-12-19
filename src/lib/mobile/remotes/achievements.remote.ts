import { z } from 'zod';
import { getAchievements, getSessionRewards } from '$lib/core/achievements/service';
import { query } from '../rpc.svelte';

const timeZoneSchema = z.string().max(64);

export const getAchievementsData = query(timeZoneSchema, async (timeZone) =>
	getAchievements(timeZone)
);
export const getSessionRewardsData = query(
	z.object({ sessionId: z.uuid(), timeZone: timeZoneSchema }),
	async ({ sessionId, timeZone }) => getSessionRewards(sessionId, timeZone)
);
