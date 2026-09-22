// Plate calculator: given target total and bar weight, compute plates per side.
// All values in grams (integer).

export interface PlateOption {
	weightG: number;
	availablePairs: number; // pairs available (Infinity for unlimited)
}

export interface PlateCalculation {
	perSide: number[];
	perSideG: number;
	achievable: boolean;
	remainderG: number;
}

export function calculatePlatesPerSide(
	targetTotalG: number,
	barWeightG: number,
	inventoryG: number[]
): PlateCalculation {
	return calculatePlatesWithInventory(
		targetTotalG,
		barWeightG,
		inventoryG.map((weightG) => ({ weightG, availablePairs: Infinity }))
	);
}

/**
 * Finds a deterministic exact loading that never uses more pairs than the gym owns.
 * All plate counts are represented per side; a pair is one plate on each side.
 */
export function calculatePlatesWithInventory(
	targetTotalG: number,
	barWeightG: number,
	inventory: PlateOption[]
): PlateCalculation {
	const remaining = targetTotalG - barWeightG;
	if (remaining < 0) {
		return { perSide: [], perSideG: 0, achievable: false, remainderG: remaining };
	}
	if (remaining === 0) {
		return { perSide: [], perSideG: 0, achievable: true, remainderG: 0 };
	}
	const perSideTarget = remaining / 2;
	if (!Number.isInteger(perSideTarget) || perSideTarget < 0) {
		return { perSide: [], perSideG: 0, achievable: false, remainderG: remaining };
	}

	const options = inventory
		.filter(
			(plate) => Number.isInteger(plate.weightG) && plate.weightG > 0 && plate.availablePairs > 0
		)
		.sort((a, b) => b.weightG - a.weightG);
	const perSide: number[] = [];

	function find(optionIndex: number, remainderG: number): boolean {
		if (remainderG === 0) return true;
		if (optionIndex === options.length) return false;

		const option = options[optionIndex];
		const maxPairs = Math.min(
			Math.floor(option.availablePairs),
			Math.floor(remainderG / option.weightG)
		);
		for (let pairs = maxPairs; pairs >= 0; pairs -= 1) {
			for (let i = 0; i < pairs; i += 1) perSide.push(option.weightG);
			if (find(optionIndex + 1, remainderG - pairs * option.weightG)) return true;
			perSide.splice(perSide.length - pairs, pairs);
		}
		return false;
	}

	const achievable = find(0, perSideTarget);
	const perSideG = perSide.reduce((sum, plateG) => sum + plateG, 0);
	return {
		perSide,
		perSideG,
		achievable,
		remainderG: targetTotalG - barWeightG - perSideG * 2
	};
}

export function barbellTotalG(barWeightG: number, platesPerSideG: number[]): number {
	const side = platesPerSideG.reduce((a, b) => a + b, 0);
	return barWeightG + side * 2;
}
