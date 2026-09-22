// Estimated 1RM. Default: Epley. Only for sensible rep ranges (1-12).

export function epley1RM(weightG: number, reps: number): number | null {
	if (!Number.isFinite(weightG) || weightG <= 0) return null;
	if (!Number.isInteger(reps) || reps < 1 || reps > 12) return null;
	if (reps === 1) return weightG;
	return Math.round(weightG * (1 + reps / 30));
}

export function brzycki1RM(weightG: number, reps: number): number | null {
	if (!Number.isFinite(weightG) || weightG <= 0) return null;
	if (!Number.isInteger(reps) || reps < 1 || reps > 12) return null;
	if (reps === 1) return weightG;
	return Math.round(weightG * (36 / (37 - reps)));
}

export function estimate1RM(weightG: number, reps: number, method: 'epley' | 'brzycki' = 'epley') {
	return method === 'brzycki' ? brzycki1RM(weightG, reps) : epley1RM(weightG, reps);
}
