export interface VolumeSet {
	loadG: number | null;
	reps: number | null;
	type?: string;
}

export function setVolume(
	loadG: number | null | undefined,
	reps: number | null | undefined
): number {
	if (loadG == null || reps == null) return 0;
	if (loadG < 0 || reps < 0) return 0;
	return loadG * reps;
}

export function sessionVolume(sets: VolumeSet[], opts?: { includeWarmups?: boolean }): number {
	const includeWarmups = opts?.includeWarmups ?? false;
	return sets.reduce((total, s) => {
		if (!includeWarmups && s.type === 'warmup') return total;
		return total + setVolume(s.loadG, s.reps);
	}, 0);
}

export function workingSetCount(types: string[]): number {
	return types.filter((t) => t !== 'warmup').length;
}
