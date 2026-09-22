import { desc, eq } from 'drizzle-orm';
import { db, sqlite } from '$lib/server/db';
import * as schema from '$lib/server/db/schema';
import { BACKUP_VERSION, backupEnvelopeSchema, type BackupEnvelope } from '$lib/schemas/backup';

const TABLE_ORDER = [
	'appSettings',
	'muscles',
	'equipment',
	'bars',
	'plateInventory',
	'exercises',
	'exerciseVariants',
	'exerciseMuscles',
	'trainingPlans',
	'trainingPlanDays',
	'plannedExercises',
	'plannedSets',
	'planScheduleSlots',
	'planScheduleOverrides',
	'workoutSessions',
	'workoutSessionExercises',
	'workoutSets',
	'bodyWeightEntries',
	'bodyMeasurements',
	'progressPhotos',
	'bodyPhases',
	'goals',
	'foods',
	'nutritionEntries',
	'nutritionTargets',
	'savedMeals',
	'savedMealItems'
] as const;

const tableMap: Record<string, object> = {
	appSettings: schema.appSettings,
	muscles: schema.muscles,
	equipment: schema.equipment,
	bars: schema.bars,
	plateInventory: schema.plateInventory,
	exercises: schema.exercises,
	exerciseVariants: schema.exerciseVariants,
	exerciseMuscles: schema.exerciseMuscles,
	trainingPlans: schema.trainingPlans,
	trainingPlanDays: schema.trainingPlanDays,
	plannedExercises: schema.plannedExercises,
	plannedSets: schema.plannedSets,
	planScheduleSlots: schema.planScheduleSlots,
	planScheduleOverrides: schema.planScheduleOverrides,
	workoutSessions: schema.workoutSessions,
	workoutSessionExercises: schema.workoutSessionExercises,
	workoutSets: schema.workoutSets,
	bodyWeightEntries: schema.bodyWeightEntries,
	bodyMeasurements: schema.bodyMeasurements,
	progressPhotos: schema.progressPhotos,
	bodyPhases: schema.bodyPhases,
	goals: schema.goals,
	foods: schema.foods,
	nutritionEntries: schema.nutritionEntries,
	nutritionTargets: schema.nutritionTargets,
	savedMeals: schema.savedMeals,
	savedMealItems: schema.savedMealItems
};

export async function exportBackup(): Promise<BackupEnvelope> {
	const data: Record<string, unknown[]> = {};
	for (const key of TABLE_ORDER) {
		const table = tableMap[key] as never;
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const rows = await (db.select() as any).from(table);
		data[key] = rows;
	}
	return {
		format: 'ascend',
		version: BACKUP_VERSION,
		exportedAt: new Date().toISOString(),
		data: data as BackupEnvelope['data']
	};
}

export async function importBackup(raw: unknown): Promise<{ importedTables: number }> {
	const parsed = backupEnvelopeSchema.parse(raw);
	if (parsed.format !== 'ascend') throw new Error('Not an Ascend backup');
	const tx = sqlite.transaction(() => {
		// Delete in reverse order to respect FKs
		for (const key of [...TABLE_ORDER].reverse()) {
			if (key === 'appSettings') continue; // keep settings row, upsert later
			const table = tableMap[key] as { name: string };
			sqlite.prepare(`DELETE FROM ${tableName(key)}`).run();
		}
		// Insert in dependency order
		for (const key of TABLE_ORDER) {
			const rows = (parsed.data[key] ?? []) as Record<string, unknown>[];
			if (rows.length === 0) continue;
			if (key === 'appSettings') {
				// Upsert singleton(s)
				for (const row of rows) {
					const cols = Object.keys(row);
					const placeholders = cols.map(() => '?').join(', ');
					sqlite
						.prepare(
							`INSERT INTO app_settings (${cols.map(snake).join(', ')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at`
						)
						.run(...cols.map((c) => (row[c] === undefined ? null : row[c])));
				}
				continue;
			}
			for (const row of rows) {
				const cols = Object.keys(row);
				if (cols.length === 0) continue;
				const placeholders = cols.map(() => '?').join(', ');
				sqlite
					.prepare(
						`INSERT OR REPLACE INTO ${tableName(key)} (${cols.map(snake).join(', ')}) VALUES (${placeholders})`
					)
					.run(...cols.map((c) => (row[c] === undefined ? null : row[c])));
			}
		}
	});
	// Use foreign_keys off during import then back on is handled by pragma; transaction ensures atomicity
	sqlite.pragma('foreign_keys=OFF');
	try {
		tx();
	} finally {
		sqlite.pragma('foreign_keys=ON');
	}
	return { importedTables: TABLE_ORDER.length };
}

function tableName(key: string): string {
	const map: Record<string, string> = {
		appSettings: 'app_settings',
		muscles: 'muscles',
		equipment: 'equipment',
		bars: 'bars',
		plateInventory: 'plate_inventory',
		exercises: 'exercises',
		exerciseVariants: 'exercise_variants',
		exerciseMuscles: 'exercise_muscles',
		trainingPlans: 'training_plans',
		trainingPlanDays: 'training_plan_days',
		plannedExercises: 'planned_exercises',
		plannedSets: 'planned_sets',
		planScheduleSlots: 'plan_schedule_slots',
		planScheduleOverrides: 'plan_schedule_overrides',
		workoutSessions: 'workout_sessions',
		workoutSessionExercises: 'workout_session_exercises',
		workoutSets: 'workout_sets',
		bodyWeightEntries: 'body_weight_entries',
		bodyMeasurements: 'body_measurements',
		progressPhotos: 'progress_photos',
		bodyPhases: 'body_phases',
		goals: 'goals',
		foods: 'foods',
		nutritionEntries: 'nutrition_entries',
		nutritionTargets: 'nutrition_targets',
		savedMeals: 'saved_meals',
		savedMealItems: 'saved_meal_items'
	};
	return map[key] ?? key;
}

function snake(camel: string): string {
	// drizzle $inferSelect uses camelCase? Actually our columns are snake in DB but
	// select returns camelCase keys? No - drizzle returns JS keys as defined in schema object keys.
	// Our schema keys are camelCase (e.g. planId) but DB columns are snake_case.
	// Raw rows from db.select() use camelCase, so we must map to snake for raw SQL.
	return camel.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
}

export async function getDatabaseInfo() {
	const tables = await sqlite.prepare(
		`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'`
	).all();
	const info: Record<string, number> = {};
	for (const t of tables as { name: string }[]) {
		const row = sqlite.prepare(`SELECT COUNT(*) as c FROM "${t.name}"`).get() as { c: number };
		info[t.name] = row.c;
	}
	return { tables: info, version: BACKUP_VERSION };
}
