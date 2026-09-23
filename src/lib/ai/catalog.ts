// The OpenRouter model catalog, kept on this device between visits: it is hundreds of rows and
// changes only when OpenRouter adds a model, so it is refreshed on request rather than every visit.

export type CatalogModel = {
	id: string;
	name: string;
	context: number;
	/** US dollars per million input tokens. */
	input: number;
	/** US dollars per million output tokens. */
	output: number;
	/** Whether the model supports tool calling, which the assistant needs to read data. */
	tools: boolean;
};

export type Catalog = { models: CatalogModel[]; fetchedAt: number };

/** Bump when the row shape changes so an old cache is ignored rather than mis-rendered. */
const KEY = 'ascend:model-catalog:v1';

const isModel = (value: unknown): value is CatalogModel => {
	const model = value as CatalogModel;
	return (
		!!model &&
		typeof model.id === 'string' &&
		typeof model.name === 'string' &&
		typeof model.context === 'number' &&
		typeof model.input === 'number' &&
		typeof model.output === 'number' &&
		typeof model.tools === 'boolean'
	);
};

export function loadCatalog(): Catalog | null {
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Partial<Catalog>;
		if (!Array.isArray(parsed.models) || typeof parsed.fetchedAt !== 'number') return null;
		const models = parsed.models.filter(isModel);
		return models.length ? { models, fetchedAt: parsed.fetchedAt } : null;
	} catch {
		return null;
	}
}

export function saveCatalog(models: CatalogModel[]): Catalog {
	const catalog = { models, fetchedAt: Date.now() };
	try {
		localStorage.setItem(KEY, JSON.stringify(catalog));
	} catch {
		// A full or blocked storage only costs the cache, not the session.
	}
	return catalog;
}

export function formatPrice(dollarsPerMillion: number) {
	if (dollarsPerMillion === 0) return '0';
	return dollarsPerMillion < 1 ? dollarsPerMillion.toFixed(2) : dollarsPerMillion.toFixed(1);
}

export function isFree(model: CatalogModel) {
	return model.input === 0 && model.output === 0;
}
