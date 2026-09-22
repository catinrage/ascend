export type CsvValue = string | number | boolean | null | undefined;

export function encodeCsv(rows: Record<string, CsvValue>[], headers?: string[]): string {
	const columns = headers ?? (rows[0] ? Object.keys(rows[0]) : []);
	if (columns.length === 0) return '';

	const lines = [columns.map(escapeCsvValue).join(',')];
	for (const row of rows) {
		lines.push(columns.map((column) => escapeCsvValue(row[column])).join(','));
	}

	return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function escapeCsvValue(value: CsvValue): string {
	if (value === null || value === undefined) return '';
	const text = String(value);
	if (!/[",\r\n]/.test(text)) return text;
	return `"${text.replaceAll('"', '""')}"`;
}
