import { query } from '$app/server';
import { z } from 'zod';
import { getAchievements, getSessionRewards } from '$lib/server/achievements/service';

// Days and weeks are counted in the browser's time zone, e.g. `Asia/Tehran`.
const timeZoneSchema = z.string().max(64);

export const getAchievementsData = query(timeZoneSchema, async (timeZone) =>
	getAchievements(timeZone)
);
export const getSessionRewardsData = query(
	z.object({ sessionId: z.uuid(), timeZone: timeZoneSchema }),
	async ({ sessionId, timeZone }) => getSessionRewards(sessionId, timeZone)
);
