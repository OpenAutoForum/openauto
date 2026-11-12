import { expect, test } from '@playwright/test';
import type { SchedulerWidget } from './scheduler-fixtures.js';

// Host withholds the tool result rather than mocking a component's loading hook.
for (const widget of [
	'booking-wizard',
	'update-wizard',
	'cancellation-wizard',
	'service-list',
	'vehicle-list',
	'dealer-list',
] as SchedulerWidget[]) {
	test(`${widget}: loading from MCP host is localized`, async ({ page }) => {
		await page.goto(`/scheduler.html?widget=${widget}&state=loading`);
		await expect(page.locator('body')).toHaveAttribute('data-connected', 'true');
		const frame = page.frameLocator('#widget');
		if (widget === 'dealer-list') {
			await expect(frame.getByText('Procurando concessionárias...', { exact: true })).toBeVisible();
		} else {
			await expect(frame.getByText(/Carregando/).first()).toBeVisible();
		}
		await expect(frame.getByText(/Loading|Searching for dealers/)).toHaveCount(0);
	});
}

for (const widget of ['update-wizard', 'cancellation-wizard'] as const) {
	test(`${widget}: provider failure is localized and internal detail never enters UI`, async ({ page }) => {
		let fail = true;
		await page.clock.install({ time: new Date('2026-10-28T01:00:00Z') });
		await page.route('**/__scheduler_tool', async (route) => {
			const call = route.request().postDataJSON();
			expect(call.name).toBe('get_appointments');
			await route.fulfill({
				json: fail
					? {
							isError: true,
							content: [{ type: 'text', text: 'INTERNAL SECRET TOKEN must not render' }],
						}
					: { content: [], structuredContent: { appointments: [] } },
			});
		});
		await page.goto(`/scheduler.html?widget=${widget}`);
		await expect(page.locator('body')).toHaveAttribute('data-connected', 'true');
		const frame = page.frameLocator('#widget');
		await expect(frame.getByText('Não foi possível carregar os agendamentos. Tente novamente.').first()).toBeVisible();
		await expect(frame.getByText(/INTERNAL SECRET TOKEN|Invalid appointment response/)).toHaveCount(0);
		fail = false;
		await frame.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
		await expect(frame.getByText('Nenhum agendamento futuro', { exact: true })).toBeVisible();
	});
}
