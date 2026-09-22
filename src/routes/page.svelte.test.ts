import { describe, test, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
describe('/+page.svelte', () => {
	test('renders the direct entry state', async () => {
		const { default: Page } = await import('./+page.svelte');
		render(Page);
		expect(screen.getByText('Loading Ascend…')).toBeInTheDocument();
	});
});
