// Assisted exercises (assisted dip or pull-up machine, band-assisted pull-ups) log the weight
// that helps lift the body, so less weight is the stronger set.

export const ASSISTED_LOAD_TYPE = 'bodyweight_assisted';

export function isAssisted(loadType: string | null | undefined): boolean {
	return loadType === ASSISTED_LOAD_TYPE;
}

/**
 * How a logged weight is stored. Assistance is not load moved, so it adds no volume and is
 * kept as assistance instead.
 */
export function setLoadColumns(loadType: string, displayWeightG: number) {
	const assisted = isAssisted(loadType);
	return {
		displayWeightG,
		normalizedExternalWeightG: assisted ? null : displayWeightG,
		assistanceWeightG: assisted ? displayWeightG : null
	};
}

/** The stronger of two sets' weights: heavier normally, lighter when it is assistance. */
export function isStrongerWeight(weightG: number, thanG: number, assisted: boolean): boolean {
	return assisted ? weightG < thanG : weightG > thanG;
}
