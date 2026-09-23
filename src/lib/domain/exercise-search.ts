// Client-side exercise search: every query word must match the name, a muscle or the
// equipment, and results are ranked so name prefixes and word starts come first.

export type SearchableExercise = {
	id: string;
	name: string;
	category?: string | null;
	equipmentCategory?: string | null;
	primaryMuscles?: string[];
	secondaryMuscles?: string[];
};

export type ExerciseFilters = { category?: string; muscle?: string; equipment?: string };

export function searchExercises<T extends SearchableExercise>(
	exercises: T[],
	query: string,
	filters: ExerciseFilters = {},
	limit = Number.POSITIVE_INFINITY
): { items: T[]; total: number } {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const matches: { exercise: T; score: number }[] = [];
	for (const exercise of exercises) {
		if (filters.category && exercise.category !== filters.category) continue;
		if (filters.equipment && exercise.equipmentCategory !== filters.equipment) continue;
		if (
			filters.muscle &&
			!exercise.primaryMuscles?.includes(filters.muscle) &&
			!exercise.secondaryMuscles?.includes(filters.muscle)
		) {
			continue;
		}
		const score = matchScore(exercise, words);
		if (score !== null) matches.push({ exercise, score });
	}
	// Without a query the caller's order is kept, so it can put suggestions first.
	if (words.length > 0) {
		matches.sort((a, b) => b.score - a.score || a.exercise.name.localeCompare(b.exercise.name));
	}
	return {
		items: matches.slice(0, limit).map((match) => match.exercise),
		total: matches.length
	};
}

function matchScore(exercise: SearchableExercise, words: string[]): number | null {
	if (words.length === 0) return 0;
	const name = exercise.name.toLowerCase();
	const nameWords = name.split(/[^a-z0-9]+/);
	const extra = [
		...(exercise.primaryMuscles ?? []),
		...(exercise.secondaryMuscles ?? []),
		(exercise.equipmentCategory ?? '').replaceAll('_', ' ')
	]
		.join(' ')
		.toLowerCase();
	let score = 0;
	for (const word of words) {
		if (name.startsWith(word)) score += 4;
		else if (nameWords.some((part) => part.startsWith(word))) score += 3;
		else if (name.includes(word)) score += 2;
		else if (extra.includes(word)) score += 1;
		else return null;
	}
	return score;
}
