import { describe, expect, it } from 'vitest';
import { encodeCsv } from './csv';

describe('encodeCsv', () => {
	it('escapes commas, quotes, and line breaks', () => {
		const csv = encodeCsv([{ name: 'Bench, press', notes: 'He said "easy"\nthen lifted' }]);
		expect(csv).toBe('\uFEFFname,notes\r\n"Bench, press","He said ""easy""\nthen lifted"\r\n');
	});

	it('keeps a header row for an empty dataset', () => {
		expect(encodeCsv([], ['date', 'weight_kg'])).toBe('\uFEFFdate,weight_kg\r\n');
	});
});
