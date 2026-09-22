// Weight helpers. Storage unit is integer grams; UI is kg by default.

export const KG_TO_G = 1000;
export const LB_TO_G = 453.59237;

export function kgToG(kg: number): number {
	return Math.round(kg * KG_TO_G);
}

export function gToKg(g: number): number {
	return g / KG_TO_G;
}

export function lbToG(lb: number): number {
	return Math.round(lb * LB_TO_G);
}

export function gToLb(g: number): number {
	return g / LB_TO_G;
}

export function formatKg(g: number | null | undefined): string {
	if (g == null) return '—';
	const kg = g / 1000;
	return `${trimNumber(kg)} kg`;
}

export function formatWeightG(g: number | null | undefined, unit: 'kg' | 'lb' = 'kg'): string {
	if (g == null) return '—';
	if (unit === 'lb') return `${trimNumber(gToLb(g))} lb`;
	return formatKg(g);
}

function trimNumber(n: number): string {
	// Keep up to 2 decimals, strip trailing zeros (62.50 -> 62.5)
	return String(Math.round(n * 100) / 100);
}

export function parseKgInput(input: string): number | null {
	const normalized = input.trim().replace(',', '.');
	if (!normalized) return null;
	const n = Number(normalized);
	if (!Number.isFinite(n) || n < 0 || n > 1000) return null;
	return Math.round(n * 1000);
}
