// Deterministic fixture data for sandbox checks: a two-day active plan,
// barbell/dumbbell/machine exercises, one completed session, and body data.
export const ids = {
	plan: '00000000-0000-4000-8000-000000000001',
	dayA: '00000000-0000-4000-8000-000000000011',
	dayB: '00000000-0000-4000-8000-000000000012',
	bench: '00000000-0000-4000-8000-000000000021',
	curl: '00000000-0000-4000-8000-000000000022',
	pulldown: '00000000-0000-4000-8000-000000000023',
	bar: '00000000-0000-4000-8000-000000000031',
	chest: '00000000-0000-4000-8000-000000000041',
	biceps: '00000000-0000-4000-8000-000000000042',
	lats: '00000000-0000-4000-8000-000000000043',
	pastSession: '00000000-0000-4000-8000-000000000051'
};

const DAY_MS = 86_400_000;

/** @param {import('better-sqlite3').Database} db */
export function seed(db) {
	const now = Date.now();
	const insert = (table, row) => {
		const columns = Object.keys(row);
		db.prepare(
			`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`
		).run(...Object.values(row));
	};

	db.transaction(() => {
		insert('bars', { id: ids.bar, name: 'Olympic Bar', weight_g: 20_000, active: 1 });
		for (const [index, weight] of [25_000, 20_000, 10_000, 5_000, 2_500, 1_250].entries()) {
			insert('plate_inventory', {
				id: `00000000-0000-4000-8000-0000000001${index}0`,
				weight_g: weight,
				available_count: 4,
				active: 1
			});
		}
		for (const [id, name] of [
			[ids.chest, 'Chest'],
			[ids.biceps, 'Biceps'],
			[ids.lats, 'Lats']
		]) {
			insert('muscles', { id, name });
		}
		for (const [id, name, loadType, rest, barId, muscle] of [
			[ids.bench, 'Bench Press', 'barbell', 120, ids.bar, ids.chest],
			[ids.curl, 'Dumbbell Curl', 'dumbbell_per_hand', 60, null, ids.biceps],
			[ids.pulldown, 'Lat Pulldown', 'machine_stack', 90, null, ids.lats]
		]) {
			insert('exercises', {
				id,
				name,
				load_type: loadType,
				default_rest_seconds: rest,
				default_bar_id: barId,
				active: 1,
				created_at: now,
				updated_at: now
			});
			insert('exercise_muscles', {
				exercise_id: id,
				muscle_id: muscle,
				role: 'primary',
				contribution: 1
			});
		}

		insert('training_plans', {
			id: ids.plan,
			name: 'Month 1',
			status: 'active',
			schedule_mode: 'sequential',
			starts_at: now - 14 * DAY_MS,
			coach_notes: 'Keep two reps in reserve.',
			created_at: now - 14 * DAY_MS,
			updated_at: now - 14 * DAY_MS
		});
		insert('training_plan_days', {
			id: ids.dayA,
			plan_id: ids.plan,
			name: 'Day 1',
			title: 'Chest + Biceps',
			position: 0
		});
		insert('training_plan_days', {
			id: ids.dayB,
			plan_id: ids.plan,
			name: 'Day 2',
			title: 'Back',
			position: 1
		});
		const planned = [
			[ids.dayA, ids.bench, 0, 120, 3],
			[ids.dayA, ids.curl, 1, 60, 3],
			[ids.dayB, ids.pulldown, 0, 90, 4]
		];
		for (const [index, [dayId, exerciseId, position, rest, setCount]] of planned.entries()) {
			const plannedExerciseId = `00000000-0000-4000-8000-0000000002${index}0`;
			insert('planned_exercises', {
				id: plannedExerciseId,
				plan_day_id: dayId,
				exercise_id: exerciseId,
				position,
				rest_seconds: rest
			});
			for (let set = 0; set < setCount; set += 1) {
				insert('planned_sets', {
					id: `00000000-0000-4000-8000-0000000002${index}${set + 1}`,
					planned_exercise_id: plannedExerciseId,
					position: set,
					type: 'working',
					min_reps: 8,
					max_reps: 12
				});
			}
		}

		// A completed Day 2 session so Day 1 is next and history is non-empty.
		const started = now - 3 * DAY_MS;
		insert('workout_sessions', {
			id: ids.pastSession,
			training_plan_id: ids.plan,
			training_plan_day_id: ids.dayB,
			scheduled_date: started,
			arrived_at: started,
			started_at: started,
			ended_at: started + 60 * 60_000,
			status: 'completed',
			created_at: started,
			updated_at: started
		});
		insert('workout_session_exercises', {
			id: '00000000-0000-4000-8000-000000000061',
			session_id: ids.pastSession,
			planned_exercise_id: '00000000-0000-4000-8000-000000000220',
			exercise_id: ids.pulldown,
			position: 0,
			is_skipped: 0
		});
		for (let set = 0; set < 3; set += 1) {
			insert('workout_sets', {
				id: `00000000-0000-4000-8000-00000000007${set}`,
				session_exercise_id: '00000000-0000-4000-8000-000000000061',
				position: set,
				type: 'working',
				status: 'completed',
				reps: 12 - set,
				load_type: 'machine_stack',
				display_weight_g: 60_000,
				normalized_external_weight_g: 60_000,
				is_failure: 0,
				completed_at: started + (set + 1) * 5 * 60_000,
				created_at: started,
				updated_at: started
			});
		}

		for (let day = 10; day >= 1; day -= 1) {
			insert('body_weight_entries', {
				id: `00000000-0000-4000-8000-0000000008${String(day).padStart(2, '0')}`,
				measured_at: now - day * DAY_MS,
				weight_g: 84_000 - (10 - day) * 150,
				condition: 'morning_fasted'
			});
		}
	})();
}
