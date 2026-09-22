import { describe, test, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/features/auth/auth.remote', () => ({
	getLockStatus: vi.fn().mockResolvedValue({ unlocked: false })
}));

describe('/+page.svelte', () => {
	test('renders the safe redirect state', async () => {
		const { default: Page } = await import('./+page.svelte');
		render(Page);
		expect(screen.getByText('Loading Ascend…')).toBeInTheDocument();
	});
});
