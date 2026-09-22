// Plate calculator: given target total and bar weight, compute plates per side.
// All values in grams (integer).

export interface PlateOption {
	weightG: number;
	availablePairs: number; // pairs available (Infinity for unlimited)
}

export function calculatePlatesPerSide(
	targetTotalG: number,
	barWeightG: number,
	inventoryG: number[]
): { perSide: number[]; perSideG: number; achievable: boolean; remainderG: number } {
	const remaining = targetTotalG - barWeightG;
	if (remaining < 0) {
		return { perSide: [], perSideG: 0, achievable: false, remainderG: remaining };
	}
	if (remaining === 0) {
		return { perSide: [], perSideG: 0, achievable: true, remainderG: 0 };
	}
	const perSideTarget = remaining / 2;
	const sorted = [...inventoryG].sort((a, b) => b - a);
	const perSide: number[] = [];
	let left = perSideTarget;
	for (const plate of sorted) {
		while (left >= plate - 0.001) {
			perSide.push(plate);
			left -= plate;
		}
	}
	// Integer rounding tolerance: plates are multiples of 250g typically,
	// allow 1g tolerance.
	const achievable = Math.abs(left) < 1;
	return {
		perSide,
		perSideG: perSideTarget - left,
		achievable,
		remainderG: Math.round(left * 2)
	};
}

export function barbellTotalG(barWeightG: number, platesPerSideG: number[]): number {
	const side = platesPerSideG.reduce((a, b) => a + b, 0);
	return barWeightG + side * 2;
}
