// The full exercise catalog: free-exercise-db with Ascend's corrections, plus Ascend's additions.
import upstream from './exercise-library.json';
import { ascendAdditions, upstreamCorrections } from './ascend-additions';
import type { CatalogExercise } from './plan';

export const upstreamCatalog = (upstream as CatalogExercise[]).map((entry) => {
	const correction = upstreamCorrections[entry.libraryId];
	return correction ? { ...entry, ...correction } : entry;
});

export const exerciseCatalog: CatalogExercise[] = [...upstreamCatalog, ...ascendAdditions];
