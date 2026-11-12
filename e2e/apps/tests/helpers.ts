import type { FrameLocator } from '@playwright/test';
import type { McpFixture } from 'sunpeak/test';
import { expect } from 'sunpeak/test';

/** Pack images are lazy-loaded: keep scrolling them into view until every one has decoded (none broken). */
export async function expectImagesLoaded(
	app: FrameLocator,
	{ min, srcContains }: { min: number; srcContains: string },
) {
	const images = app.locator('img');
	await expect.poll(() => images.count()).toBeGreaterThanOrEqual(min);
	await expect
		.poll(
			() =>
				images.evaluateAll(
					(els, needle) =>
						els.every((el) => {
							const image = el as HTMLImageElement;
							image.scrollIntoView({ block: 'center' });
							return image.src.includes(needle) && image.complete && image.naturalWidth > 0;
						}),
					srcContains,
				),
			{ message: 'every image is from the pack and decoded', timeout: 20_000 },
		)
		.toBe(true);
}

export function structured<T>(result: { structuredContent?: unknown; isError?: boolean; content?: unknown }): T {
	expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
	expect(result.structuredContent).toBeDefined();
	return result.structuredContent as T;
}

const isoDate = (daysAhead: number) => new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10);

export const DEALER_ID = 'KM001';
export const VIN = 'KM1S0000000000001';

/**
 * Books a service appointment for the signed-in demo customer on the first open day in the 7 days from
 * `daysAhead` and returns its id. Callers use disjoint windows so parallel hosts never contend for a slot.
 */
export async function bookAppointment(mcp: McpFixture, daysAhead: number): Promise<string> {
	const slots = structured<{
		availableTimeslots: { days: { calendarDate: string; timeslots: { time: string; isOpen: boolean }[] }[] };
	}>(
		await mcp.callTool('get_available_time_slots', {
			dealerId: DEALER_ID,
			startDate: isoDate(daysAhead),
			endDate: isoDate(daysAhead + 6),
			opCodeIDs: ['SVC-001'],
			vin: VIN,
		}),
	);
	const day = slots.availableTimeslots.days.find((candidate) => candidate.timeslots.some((slot) => slot.isOpen));
	const time = day?.timeslots.find((slot) => slot.isOpen)?.time;
	expect(day && time, 'an open slot within the 7-day window').toBeTruthy();
	const booked = structured<{ appointment: { appointmentId: string } }>(
		await mcp.callTool('book_appointment', {
			dealerId: DEALER_ID,
			appointmentDate: day?.calendarDate,
			appointmentTime: time,
			customer: { identifier: 'cust-km-001', name: { firstName: 'Avery', lastName: 'Holloway' } },
			vehicle: { vin: VIN },
			serviceOperations: [{ opCodeID: 'SVC-001' }],
		}),
	);
	return booked.appointment.appointmentId;
}

/** Loading lazy images scrolls the page; restore the top so screenshots are deterministic. */
export async function scrollToTop(app: FrameLocator) {
	await app.locator('body').evaluate(() => {
		for (const el of document.querySelectorAll('*')) el.scrollTop = 0;
		window.scrollTo(0, 0);
	});
}

/** The widget reads the host theme from `data-theme` on <html> and switches `color-scheme` with it. */
export async function expectTheme(app: FrameLocator, theme: 'light' | 'dark') {
	await expect(app.locator('html')).toHaveAttribute('data-theme', theme);
	await expect.poll(() => app.locator('html').evaluate((el) => getComputedStyle(el).colorScheme)).toBe(theme);
}
