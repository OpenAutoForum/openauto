import { expect, test } from 'sunpeak/test';
import { bookAppointment, expectTheme } from './helpers.js';

// Each test books inside its own 7-day window so the hosts, which run in parallel, never contend for a slot.
const daysAhead = (host: string, offset: number) => offset + (host === 'chatgpt' ? 0 : 14);

test.describe('scheduling wizards', () => {
	test('start_booking renders the vehicle step', async ({ inspector }) => {
		const result = await inspector.renderTool('start_booking', {});
		const app = result.app();
		await expect(app.getByText('Select your vehicle')).toBeVisible();
		await expect(app.getByText('2022 Kestrel Strata Sport')).toBeVisible();
	});

	test('start_booking renders in the dark theme', async ({ inspector }) => {
		const result = await inspector.renderTool('start_booking', {}, { theme: 'dark' });
		await expectTheme(result.app(), 'dark');
		await expect(result.app().getByText('Select your vehicle')).toBeVisible();
	});

	test('start_update shows the booked appointment', async ({ inspector, mcp }) => {
		const appointmentId = await bookAppointment(mcp, daysAhead(inspector.host, 20));
		try {
			const result = await inspector.renderTool('start_update', {});
			const app = result.app();
			await expect(app.getByText('No upcoming appointments')).toHaveCount(0);
			await expect(app.getByText('Kestrel Motors of Brookhaven').first()).toBeVisible();
		} finally {
			await mcp.callTool('cancel_appointment', { appointmentId, dealerId: 'KM001' });
		}
	});

	test('start_cancellation shows the booked appointment', async ({ inspector, mcp }) => {
		const appointmentId = await bookAppointment(mcp, daysAhead(inspector.host, 27));
		try {
			const result = await inspector.renderTool('start_cancellation', {}, { theme: 'dark' });
			const app = result.app();
			await expectTheme(app, 'dark');
			await expect(app.getByText('No upcoming appointments')).toHaveCount(0);
			await expect(app.getByText('Kestrel Motors of Brookhaven').first()).toBeVisible();
		} finally {
			await mcp.callTool('cancel_appointment', { appointmentId, dealerId: 'KM001' });
		}
	});
});
