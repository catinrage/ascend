import { getTableColumns, type Table } from 'drizzle-orm';
import { db, sqlite } from '$lib/core/runtime';
import * as schema from '$lib/core/db/schema';
import {
	BACKUP_MEASURE_VERSION,
	BACKUP_VERSION,
	backupEnvelopeSchema,
	type BackupEnvelope
} from '$lib/schemas/backup';
import { encodeCsv, type CsvValue } from './csv';
import {
	clearProgressPhotoFiles,
	exportProgressPhotoAttachment,
	restoreProgressPhotoAttachment
} from '$lib/core/body/service';
import { applyCatalogMeasures, installExerciseLibrary } from '$lib/core/library/catalog/install';
import { ensureAppInitialized } from '$lib/core/settings/service';
import { UserError } from '$lib/core/errors';

export const CSV_DATASETS = [
	'workouts',
	'sets',
	'body-weight',
	'measurements',
	'nutrition',
	'goals'
] as const;

export type CsvDataset = (typeof CSV_DATASETS)[number];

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
	'habits',
	'habitSchedules',
	'habitCheckins',
	'habitPreferences',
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
	habits: schema.habits,
	habitSchedules: schema.habitSchedules,
	habitCheckins: schema.habitCheckins,
	habitPreferences: schema.habitPreferences,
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
	data.progressPhotoFiles = await Promise.all(
		(data.progressPhotos as { filePath: string }[]).map(async (photo) => ({
			filePath: photo.filePath,
			dataBase64: await exportProgressPhotoAttachment(photo.filePath)
		}))
	);
	return {
		format: 'ascend',
		version: BACKUP_VERSION,
		exportedAt: new Date().toISOString(),
		data: data as BackupEnvelope['data']
	};
}

export async function importBackup(raw: unknown): Promise<{ importedTables: number }> {
	const parsed = backupEnvelopeSchema.parse(raw);
	if (parsed.format !== 'ascend') throw new UserError('Not an Ascend backup');
	const photoFiles = parseProgressPhotoFiles(parsed);
	for (const photo of photoFiles) {
		await restoreProgressPhotoAttachment(photo.filePath, photo.dataBase64);
	}
	const tx = sqlite.transaction(() => {
		// Delete in reverse order to respect FKs
		for (const key of [...TABLE_ORDER].reverse()) {
			if (key === 'appSettings') continue; // keep settings row, upsert later
			sqlite.prepare(`DELETE FROM ${tableName(key)}`).run();
		}
		// Insert in dependency order
		for (const key of TABLE_ORDER) {
			const rows = (parsed.data[key] ?? []) as Record<string, unknown>[];
			if (rows.length === 0) continue;
			if (key === 'appSettings') {
				// Upsert singleton(s)
				for (const row of rows) {
					const cols = rowColumns(key, row);
					const placeholders = cols.map(() => '?').join(', ');
					sqlite
						.prepare(
							`INSERT INTO app_settings (${cols.map((c) => c.column).join(', ')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at`
						)
						.run(...cols.map((c) => (row[c.field] === undefined ? null : row[c.field])));
				}
				continue;
			}
			for (const row of rows) {
				const cols = rowColumns(key, row);
				if (cols.length === 0) continue;
				const placeholders = cols.map(() => '?').join(', ');
				sqlite
					.prepare(
						`INSERT OR REPLACE INTO ${tableName(key)} (${cols.map((c) => c.column).join(', ')}) VALUES (${placeholders})`
					)
					.run(...cols.map((c) => (row[c.field] === undefined ? null : row[c.field])));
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
	if (parsed.version < BACKUP_MEASURE_VERSION) applyCatalogMeasures();
	return { importedTables: TABLE_ORDER.length };
}

/**
 * Erases every table (including settings) and stored photos, then recreates the default
 * settings and the bundled exercise library, leaving the app as after a fresh install.
 */
export async function resetAllData() {
	const tables = (
		sqlite
			.prepare(
				`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'`
			)
			.all() as { name: string }[]
	).map((table) => table.name);
	const erase = sqlite.transaction(() => {
		for (const table of tables) sqlite.prepare(`DELETE FROM "${table}"`).run();
	});
	sqlite.pragma('foreign_keys=OFF');
	try {
		erase();
	} finally {
		sqlite.pragma('foreign_keys=ON');
	}
	await clearProgressPhotoFiles();
	await ensureAppInitialized();
	const library = installExerciseLibrary();
	return { erasedTables: tables.length, exercises: library.added };
}

function parseProgressPhotoFiles(parsed: BackupEnvelope) {
	const photoRows = (parsed.data.progressPhotos ?? []) as Record<string, unknown>[];
	const attachments = (parsed.data.progressPhotoFiles ?? []).map((row) => {
		if (typeof row.filePath !== 'string' || typeof row.dataBase64 !== 'string') {
			throw new UserError('Backup contains an invalid progress photo attachment.');
		}
		return { filePath: row.filePath, dataBase64: row.dataBase64 };
	});

	if (parsed.version >= 4) {
		const attachedPaths = new Set(attachments.map((attachment) => attachment.filePath));
		for (const photo of photoRows) {
			if (typeof photo.filePath !== 'string' || !attachedPaths.has(photo.filePath)) {
				throw new UserError('Backup is missing a progress photo attachment.');
			}
		}
	}
	return attachments;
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
		habits: 'habits',
		habitSchedules: 'habit_schedules',
		habitCheckins: 'habit_checkins',
		habitPreferences: 'habit_preferences',
		foods: 'foods',
		nutritionEntries: 'nutrition_entries',
		nutritionTargets: 'nutrition_targets',
		savedMeals: 'saved_meals',
		savedMealItems: 'saved_meal_items'
	};
	return map[key] ?? key;
}

/**
 * The SQL columns for a backup row: schema keys mapped to their real column names (which
 * are not always the snake_case of the key, e.g. legacyPinHash is pin_hash). Keys the
 * table does not have, such as columns from another app version, are left out.
 */
function rowColumns(key: string, row: Record<string, unknown>) {
	const columns = getTableColumns(tableMap[key] as Table);
	return Object.keys(row)
		.filter((field) => field in columns)
		.map((field) => ({ field, column: columns[field].name }));
}

export async function getDatabaseInfo() {
	const tables = await sqlite
		.prepare(
			`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'`
		)
		.all();
	const info: Record<string, number> = {};
	for (const t of tables as { name: string }[]) {
		const row = sqlite.prepare(`SELECT COUNT(*) as c FROM "${t.name}"`).get() as { c: number };
		info[t.name] = row.c;
	}
	return { tables: info, version: BACKUP_VERSION };
}

export function exportCsvDataset(dataset: CsvDataset) {
	const { rows, headers } = csvRows(dataset);
	return {
		filename: `${dataset}-${new Date().toISOString().slice(0, 10)}.csv`,
		content: encodeCsv(rows, headers),
		rowCount: rows.length
	};
}

function csvRows(dataset: CsvDataset): {
	rows: Record<string, CsvValue>[];
	headers: string[];
} {
	switch (dataset) {
		case 'workouts':
			return queryCsv(
				`SELECT ws.id AS session_id,
					ws.started_at AS started_at,
					ws.ended_at AS ended_at,
					ws.status,
					ws.kind,
					tp.name AS plan,
					COALESCE(tpd.title, tpd.name) AS workout,
					ROUND((ws.ended_at - ws.started_at) / 60000.0, 1) AS duration_minutes,
					COUNT(CASE WHEN wset.status = 'completed' AND wset.type = 'working' THEN 1 END) AS working_sets,
					ROUND(COALESCE(SUM(CASE WHEN wset.status = 'completed' THEN wset.normalized_external_weight_g * wset.reps END), 0) / 1000.0, 2) AS volume_kg,
					ws.energy_before,
					ws.energy_after,
					ws.difficulty,
					ws.notes
				FROM workout_sessions ws
				LEFT JOIN training_plans tp ON tp.id = ws.training_plan_id
				LEFT JOIN training_plan_days tpd ON tpd.id = ws.training_plan_day_id
				LEFT JOIN workout_session_exercises wse ON wse.session_id = ws.id
				LEFT JOIN workout_sets wset ON wset.session_exercise_id = wse.id
				GROUP BY ws.id
				ORDER BY ws.started_at DESC`,
				['started_at', 'ended_at']
			);
		case 'sets':
			return queryCsv(
				`SELECT wset.id AS set_id,
					ws.id AS session_id,
					ws.started_at AS workout_date,
					e.name AS exercise,
					wset.position + 1 AS set_number,
					wset.type,
					wset.status,
					wset.load_type,
					ROUND(wset.display_weight_g / 1000.0, 3) AS display_weight_kg,
					ROUND(wset.normalized_external_weight_g / 1000.0, 3) AS normalized_weight_kg,
					wset.reps,
					wset.duration_seconds,
					wset.bouts_json AS bouts,
					wset.rir,
					ROUND(wset.rpe_x10 / 10.0, 1) AS rpe,
					wset.is_failure,
					wset.completed_at,
					wset.notes
				FROM workout_sets wset
				JOIN workout_session_exercises wse ON wse.id = wset.session_exercise_id
				JOIN workout_sessions ws ON ws.id = wse.session_id
				JOIN exercises e ON e.id = wse.exercise_id
				ORDER BY ws.started_at DESC, wse.position, wset.position`,
				['workout_date', 'completed_at']
			);
		case 'body-weight':
			return queryCsv(
				`SELECT id, measured_at, ROUND(weight_g / 1000.0, 3) AS weight_kg, condition, notes
				FROM body_weight_entries ORDER BY measured_at DESC`,
				['measured_at']
			);
		case 'measurements':
			return queryCsv(
				`SELECT id, measured_at, type, custom_name, ROUND(value_mm / 10.0, 1) AS value_cm, notes
				FROM body_measurements ORDER BY measured_at DESC`,
				['measured_at']
			);
		case 'nutrition':
			return queryCsv(
				`SELECT ne.id, ne.consumed_at, f.name AS food, ne.amount_g, ne.calories,
					ROUND(ne.protein_x10 / 10.0, 1) AS protein_g,
					ROUND(ne.carbs_x10 / 10.0, 1) AS carbs_g,
					ROUND(ne.fat_x10 / 10.0, 1) AS fat_g,
					ne.water_ml, ne.meal, ne.notes
				FROM nutrition_entries ne
				LEFT JOIN foods f ON f.id = ne.food_id
				ORDER BY ne.consumed_at DESC`,
				['consumed_at']
			);
		case 'goals':
			return queryCsv(
				`SELECT g.id, g.type, g.name, e.name AS exercise, g.measurement_type,
					g.start_value, g.target_value, g.unit, g.starts_at, g.target_at,
					g.completed_at, g.status, g.notes
				FROM goals g
				LEFT JOIN exercises e ON e.id = g.exercise_id
				ORDER BY COALESCE(g.starts_at, 0) DESC`,
				['starts_at', 'target_at', 'completed_at']
			);
	}
}

function queryCsv(sql: string, timestampColumns: string[]) {
	const rows = sqlite.prepare(sql).all() as Record<string, CsvValue>[];
	const headers = columnsFromSql(rows, sql);
	return {
		headers,
		rows: rows.map((row) => {
			const formatted = { ...row };
			for (const column of timestampColumns) {
				const value = formatted[column];
				if (typeof value === 'number') formatted[column] = new Date(value).toISOString();
			}
			return formatted;
		})
	};
}

function columnsFromSql(rows: Record<string, CsvValue>[], sql: string): string[] {
	if (rows[0]) return Object.keys(rows[0]);
	return sqlite
		.prepare(sql)
		.columns()
		.map((column) => column.name);
}
