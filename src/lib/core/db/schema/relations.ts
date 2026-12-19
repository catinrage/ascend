import { relations } from 'drizzle-orm';
import { trainingPlanDays, trainingPlans, plannedExercises, plannedSets } from './training';
import { workoutSessionExercises, workoutSessions, workoutSets } from './workouts';
import { savedMealItems, savedMeals } from './nutrition';

export const trainingPlanDaysRelations = relations(trainingPlanDays, ({ one }) => ({
	plan: one(trainingPlans, {
		fields: [trainingPlanDays.planId],
		references: [trainingPlans.id]
	})
}));

export const plannedExercisesRelations = relations(plannedExercises, ({ one, many }) => ({
	day: one(trainingPlanDays, {
		fields: [plannedExercises.planDayId],
		references: [trainingPlanDays.id]
	}),
	sets: many(plannedSets)
}));

export const plannedSetsRelations = relations(plannedSets, ({ one }) => ({
	exercise: one(plannedExercises, {
		fields: [plannedSets.plannedExerciseId],
		references: [plannedExercises.id]
	})
}));

export const workoutSessionExercisesRelations = relations(
	workoutSessionExercises,
	({ one, many }) => ({
		session: one(workoutSessions, {
			fields: [workoutSessionExercises.sessionId],
			references: [workoutSessions.id]
		}),
		sets: many(workoutSets)
	})
);

export const workoutSetsRelations = relations(workoutSets, ({ one }) => ({
	sessionExercise: one(workoutSessionExercises, {
		fields: [workoutSets.sessionExerciseId],
		references: [workoutSessionExercises.id]
	})
}));

export const savedMealItemsRelations = relations(savedMealItems, ({ one }) => ({
	meal: one(savedMeals, {
		fields: [savedMealItems.savedMealId],
		references: [savedMeals.id]
	})
}));
