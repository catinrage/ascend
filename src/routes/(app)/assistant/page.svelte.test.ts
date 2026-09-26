import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/svelte';

vi.mock('@ai-sdk/svelte', () => ({
	Chat: class {
		status = 'ready';
		messages = [
			{
				id: 'assistant-1',
				role: 'assistant',
				parts: [
					{
						type: 'tool-get_today',
						toolCallId: 'call-1',
						state: 'output-available',
						input: {},
						output: {}
					},
					{ type: 'text', text: '\n\n\n\n' },
					{
						type: 'tool-get_plan',
						toolCallId: 'call-2',
						state: 'output-available',
						input: { purpose: 'Get active plan details' },
						output: {}
					},
					{ type: 'text', text: 'This is a structured plan.' }
				]
			}
		];
		lastMessage = null;
		stop() {}
		sendMessage() {
			return Promise.resolve();
		}
	}
}));

vi.mock('$lib/features/ai/ai.remote', () => ({
	getAiSettings: async () => ({ hasKey: true, model: 'test-model' })
}));

describe('assistant message layout', () => {
	const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
	beforeAll(() => {
		HTMLElement.prototype.scrollIntoView = vi.fn();
	});
	afterAll(() => {
		HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
	});

	test('does not render blank text parts between tool call badges', async () => {
		const { default: Page } = await import('./+page.svelte');
		render(Page);
		const article = await screen.findByRole('article');
		expect(article.querySelectorAll('details')).toHaveLength(2);
		expect(article).toHaveTextContent('This is a structured plan.');
		expect(
			[...article.querySelectorAll('p')].filter((paragraph) => !paragraph.textContent?.trim())
		).toHaveLength(0);
	});
});
