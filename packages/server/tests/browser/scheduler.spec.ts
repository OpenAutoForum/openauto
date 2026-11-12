import { expect, type Page, test } from '@playwright/test';
import {
	dealer,
	initialAppointment,
	type SchedulerWidget,
	services,
	slotResult,
	transport,
	vehicle,
} from './scheduler-fixtures.js';

type Call = {
	name: string;
	arguments?: Record<string, unknown>;
	_meta?: Record<string, unknown>;
};
type Host = {
	calls: Call[];
	messages: Array<{ content: Array<{ text: string }> }>;
	links: string[];
	setLocale: (locale: string) => void;
};
const host = (page: Page) => page.evaluate(() => (window as unknown as { schedulerHost: Host }).schedulerHost);
const callsFor = async (page: Page, name: string) => (await host(page)).calls.filter((call) => call.name === name);
const ui = (page: Page) => page.frameLocator('#widget');
const moneyBR = (amount: number) =>
	new Intl.NumberFormat('pt-BR', {
		style: 'currency',
		currency: 'BRL',
		minimumFractionDigits: 2,
	}).format(amount);

async function open(
	page: Page,
	widget: SchedulerWidget,
	theme: string,
	extra = '',
	beforeNavigate?: () => Promise<void>,
) {
	page.on('pageerror', (error) => console.error('Scheduler browser error:', error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') console.error(message.text());
	});
	await page.clock.install({ time: new Date('2026-10-28T01:00:00Z') });
	await page.route('**/__scheduler_tool', async (route) => {
		const call = route.request().postDataJSON() as Call;
		let structuredContent: Record<string, unknown>;
		switch (call.name) {
			case 'search_dealers':
				structuredContent = { dealers: [dealer], count: 1 };
				break;
			case 'get_service_operations':
				structuredContent = { serviceOperations: services };
				break;
			case 'get_available_time_slots':
				structuredContent = slotResult;
				break;
			case 'get_booking_options':
				structuredContent = { transportationOptions: [transport] };
				break;
			case 'get_appointments':
				structuredContent = {
					appointments: [
						{
							...initialAppointment,
							appointmentId: 'ELAPSED',
							appointmentTime: '21:00',
							serviceOperations: [
								{
									opCodeID: 'OLD',
									serviceOperationsDescription: 'Atendimento já encerrado',
								},
							],
						},
						initialAppointment,
					],
				};
				break;
			case 'book_appointment':
				structuredContent = {
					appointment: {
						...initialAppointment,
						...call.arguments,
						appointmentTimezone: 'America/Sao_Paulo',
					},
				};
				break;
			case 'update_appointment':
				structuredContent = {
					success: true,
					appointment: {
						...initialAppointment,
						...(call.arguments?.updates as object),
					},
				};
				break;
			case 'cancel_appointment':
				structuredContent = {
					success: true,
					appointmentId: initialAppointment.appointmentId,
					status: 'CANCELLED',
				};
				break;
			default:
				throw new Error(`Unexpected scheduler tool ${call.name}`);
		}
		await route.fulfill({ json: { content: [], structuredContent } });
	});
	await beforeNavigate?.();
	await page.goto(`/scheduler.html?widget=${widget}&theme=${theme}${extra}`);
	await expect(page.locator('body')).toHaveAttribute('data-connected', 'true');
}
async function responsive(page: Page, theme: string) {
	await expect(ui(page).locator('html')).toHaveAttribute('data-theme', theme);
	const dimensions = await ui(page)
		.locator('html')
		.evaluate((element) => ({
			width: element.clientWidth,
			scroll: element.scrollWidth,
		}));
	expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width + 1);
}
async function expectMessage(page: Page, marker: string, text: string, locale = 'pt-BR') {
	await expect
		.poll(async () =>
			(await host(page)).messages
				.flatMap((message) => message.content.map((content) => content.text))
				.find((message) => message.includes(marker)),
		)
		.toContain(text);
	const message = (await host(page)).messages
		.flatMap((entry) => entry.content.map((content) => content.text))
		.find((entry) => entry.includes(marker));
	expect(message).toContain(`Responda em ${locale}.`);
}
async function toBookingServices(page: Page) {
	await expect(ui(page).getByRole('heading', { name: 'Selecione seu veículo' })).toBeVisible();
	await expect(ui(page).getByText('12.000 km', { exact: true })).toBeVisible();
	await ui(page)
		.getByRole('button', { name: /2026 Example Motors Kestrix/ })
		.click();
	const dealerCard = ui(page).getByRole('button', {
		name: /Example Motors Centro/,
	});
	await expect(dealerCard).toContainText('2,5 km');
	await dealerCard.click();
	await expect(ui(page).getByRole('heading', { name: 'Selecione os serviços' })).toBeVisible();
}

for (const failFirstRequest of [false, true]) {
	test(`booking preserves vehicle-specific slot context${failFirstRequest ? ' through retry' : ''}`, async ({
		page,
	}) => {
		await open(page, 'booking-wizard', 'light');
		let attempts = 0;
		await page.route('**/__scheduler_tool', async (route) => {
			const call = route.request().postDataJSON() as Call;
			if (call.name !== 'get_available_time_slots') {
				await route.fallback();
				return;
			}
			attempts++;
			// The provider rejects engine-specific operations without the selected VIN.
			const invalidContext = call.arguments?.vin !== vehicle.vin;
			const transientFailure = failFirstRequest && attempts <= 3;
			await route.fulfill({
				json:
					invalidContext || transientFailure
						? {
								isError: true,
								content: [{ type: 'text', text: 'Slots unavailable' }],
							}
						: { content: [], structuredContent: slotResult },
			});
		});
		await toBookingServices(page);
		await ui(page)
			.getByRole('button', { name: /^Troca de óleo R\$/ })
			.click();
		await ui(page)
			.getByRole('button', { name: /Continuar/ })
			.click();
		if (failFirstRequest) {
			await expect(ui(page).getByRole('alert').first()).toContainText('Não foi possível carregar os horários');
			await ui(page).getByRole('button', { name: 'Tentar novamente', exact: true }).click();
		}
		await ui(page)
			.getByRole('button', { name: /Selecionar.*27.*23:00/ })
			.click();
		await ui(page)
			.getByRole('button', { name: /Aguardar na concessionária/ })
			.click();
		await expect(ui(page).getByRole('heading', { name: 'Revise seu agendamento' })).toBeVisible();
		await expect(ui(page).getByText(moneyBR(125.75), { exact: true })).toHaveCount(2);
		const calls = await callsFor(page, 'get_available_time_slots');
		expect(calls).toHaveLength(failFirstRequest ? 4 : 1);
		for (const call of calls) {
			expect(call.arguments).toMatchObject({
				dealerId: dealer.dealerId,
				vin: vehicle.vin,
				opCodeIDs: ['OIL'],
				startDate: '2026-10-27',
				endDate: '2026-11-10',
			});
		}
	});
}

for (const widget of ['update-wizard', 'cancellation-wizard'] as const) {
	for (const failInitially of [false, true]) {
		test(`${widget}: appointment-first list across dealers${failInitially ? ' after retry' : ''}`, async ({ page }) => {
			let failedRead = false;
			const configureProvider = async () =>
				page.route('**/__scheduler_tool', async (route) => {
					const call = route.request().postDataJSON() as Call;
					if (call.name !== 'get_appointments') return route.fallback();
					const dealerId = call.arguments?.dealerId;
					if (dealerId === 'SECOND' && failInitially && !failedRead) {
						failedRead = true;
						return route.fulfill({ json: { isError: true, content: [] } });
					}
					await route.fulfill({
						json: {
							content: [],
							structuredContent: {
								appointments: [
									{
										...initialAppointment,
										appointmentId: dealerId === 'SECOND' ? 'SECOND-APPT' : 'FIRST-APPT',
										dealerId,
										dealerName: undefined,
										serviceOperations: [
											{
												opCodeID: 'OIL',
												serviceOperationsDescription:
													dealerId === 'SECOND' ? 'Serviço na segunda loja' : 'Serviço na primeira loja',
											},
										],
									},
								],
							},
						},
					});
				});
			await open(page, widget, 'light', '&state=multiple-appointments', configureProvider);
			if (failInitially) {
				await expect(ui(page).getByRole('alert').first()).toBeVisible();
				await expect(ui(page).getByRole('button', { name: /Serviço na primeira loja/ })).toHaveCount(0);
				await ui(page).getByRole('button', { name: 'Tentar novamente', exact: true }).click();
			}
			await expect(ui(page).getByRole('heading', { name: 'Selecione o agendamento' })).toBeVisible();
			await expect(ui(page).getByRole('heading', { name: 'Selecione a concessionária' })).toHaveCount(0);
			await expect(ui(page).getByRole('button', { name: /Serviço na primeira loja/ })).toBeVisible();
			const second = ui(page).getByRole('button', {
				name: /Serviço na segunda loja/,
			});
			await expect(second).toContainText('Segunda concessionária');
			await second.click();
			if (widget === 'update-wizard') {
				await ui(page).getByRole('button', { name: 'Alterar Comentários', exact: true }).click();
				await ui(page).getByRole('textbox').fill('Novo comentário');
				await ui(page).getByRole('button', { name: 'Salvar', exact: true }).click();
				await ui(page).getByRole('button', { name: 'Revisar alterações', exact: true }).click();
				await expect.poll(async () => (await callsFor(page, 'update_appointment')).length).toBe(0);
				await ui(page).getByRole('button', { name: 'Confirmar alterações', exact: true }).click();
			} else {
				await expect.poll(async () => (await callsFor(page, 'cancel_appointment')).length).toBe(0);
				await ui(page)
					.getByRole('button', {
						name: 'Cancelar agendamento permanentemente',
						exact: true,
					})
					.click();
			}
			const toolName = widget === 'update-wizard' ? 'update_appointment' : 'cancel_appointment';
			await expect.poll(async () => (await callsFor(page, toolName)).length).toBe(1);
			expect((await callsFor(page, toolName))[0].arguments).toMatchObject({
				appointmentId: 'SECOND-APPT',
				dealerId: 'SECOND',
			});
		});
	}
	test(`${widget}: no appointments starts with the empty state`, async ({ page }) => {
		await open(page, widget, 'light');
		await page.route('**/__scheduler_tool', async (route) => {
			const call = route.request().postDataJSON() as Call;
			if (call.name !== 'get_appointments') return route.fallback();
			await route.fulfill({
				json: { content: [], structuredContent: { appointments: [] } },
			});
		});
		await page.reload();
		await expect(ui(page).getByText('Nenhum agendamento futuro', { exact: true })).toBeVisible();
		await expect(ui(page).getByRole('heading', { name: 'Selecione a concessionária' })).toHaveCount(0);
	});
	test(`${widget}: resumes legacy dealership selection on the appointment list`, async ({ page }) => {
		const key =
			widget === 'update-wizard' ? 'wizard-update:browser-update-wizard' : 'wizard-cancellation:browser-cancel';
		await page.addInitScript(
			({ key }) =>
				localStorage.setItem(
					key,
					JSON.stringify({
						currentStep: 'selectDealer',
						selectedDealerId: 'TM1',
					}),
				),
			{ key },
		);
		await open(page, widget, 'light');
		await expect(ui(page).getByRole('heading', { name: 'Selecione o agendamento' })).toBeVisible();
		await expect(ui(page).getByRole('heading', { name: 'Selecione a concessionária' })).toHaveCount(0);
	});
}

test('conversation vehicle skips selection, stays visible, and can be changed without being reapplied', async ({
	page,
}) => {
	await open(page, 'booking-wizard', 'light', `&selectedVehicleVin=${vehicle.vin}`);
	await expect(ui(page).getByRole('heading', { name: 'Selecione uma concessionária' })).toBeVisible();
	await expect(ui(page).getByRole('heading', { name: 'Selecione seu veículo' })).toHaveCount(0);
	await expect(ui(page).getByRole('button', { name: 'Trocar veículo' })).toBeVisible();
	await expect(
		ui(page).getByText(`2026 Example Motors Kestrix ${vehicle.trim ?? ''}`, {
			exact: true,
		}),
	).toBeVisible();
	await page.reload();
	await expect(ui(page).getByRole('heading', { name: 'Selecione uma concessionária' })).toBeVisible();
	await ui(page).getByRole('button', { name: 'Trocar veículo' }).click();
	await expect(ui(page).getByRole('heading', { name: 'Selecione seu veículo' })).toBeVisible();
	await page.reload();
	await expect(ui(page).getByRole('heading', { name: 'Selecione seu veículo' })).toBeVisible();
	await ui(page)
		.getByRole('button', { name: /2026 Example Motors Kestrix/ })
		.click();
	await ui(page)
		.getByRole('button', { name: /Example Motors Centro/ })
		.click();
	await expect(ui(page).getByRole('heading', { name: 'Selecione os serviços' })).toBeVisible();
	expect((await callsFor(page, 'get_service_operations')).at(-1)?.arguments?.vin).toBe(vehicle.vin);
	await ui(page).getByRole('button', { name: 'Trocar veículo' }).click();
	await expect(ui(page).getByRole('heading', { name: 'Selecione seu veículo' })).toBeVisible();
	await ui(page)
		.getByRole('button', { name: /2026 Example Motors Lumora One/ })
		.click();
	await expect(ui(page).getByRole('heading', { name: 'Selecione uma concessionária' })).toBeVisible();
	await ui(page)
		.getByRole('button', { name: /Example Motors Centro/ })
		.click();
	await expect(ui(page).getByRole('heading', { name: 'Selecione os serviços' })).toBeVisible();
	expect((await callsFor(page, 'get_service_operations')).at(-1)?.arguments?.vin).toBe('DEMO00000000000002');
	await page.reload();
	await expect(ui(page).getByRole('heading', { name: 'Selecione os serviços' })).toBeVisible();
	await expect(ui(page).getByText('2026 Example Motors Lumora One', { exact: true })).toBeVisible();
});

test('invalid bootstrap vehicle still requires selection', async ({ page }) => {
	await open(page, 'booking-wizard', 'light', '&selectedVehicleVin=NOT-OWNED');
	await expect(ui(page).getByRole('heading', { name: 'Selecione seu veículo' })).toBeVisible();
	expect(await callsFor(page, 'search_dealers')).toHaveLength(0);
});

for (const viewport of ['desktop', 'mobile'] as const) {
	for (const theme of ['light', 'dark'] as const) {
		test.describe(`${viewport}/${theme}`, () => {
			test.use({
				viewport: viewport === 'mobile' ? { width: 390, height: 844 } : { width: 1280, height: 900 },
				timezoneId: 'Asia/Tokyo',
				colorScheme: theme,
			});
			test('booking em português: ajuda → revisão → confirmação com BRL/km e dia São Paulo', async ({ page }) => {
				await open(page, 'booking-wizard', theme);
				await ui(page).getByRole('button', { name: 'Ajuda', exact: true }).click();
				const dialog = ui(page).getByRole('dialog');
				await dialog.getByRole('textbox').fill('Qual veículo devo escolher?');
				await dialog.getByRole('button', { name: 'Perguntar', exact: true }).click();
				await expectMessage(page, '[BOOKING WIZARD HELP REQUEST]', 'Qual veículo devo escolher?');
				await toBookingServices(page);
				await expect(ui(page).getByText(moneyBR(125.75), { exact: true })).toBeVisible();
				await ui(page)
					.getByRole('button', {
						name: /^Troca de óleo R\$\s125,75 Aproximadamente 30 min$/,
					})
					.click();
				await ui(page)
					.getByRole('button', {
						name: /^Rodízio de pneus R\$\s42,35 Aproximadamente 15 min$/,
					})
					.click();
				await ui(page)
					.getByRole('button', { name: /Continuar/ })
					.click();
				await expect(ui(page).getByRole('button', { name: /Selecionar.*21:00/ })).toHaveCount(0);
				await ui(page)
					.getByRole('button', { name: /Selecionar.*27.*23:00/ })
					.click();
				await ui(page)
					.getByRole('button', { name: /Aguardar na concessionária/ })
					.click();
				await expect(ui(page).getByRole('heading', { name: 'Revise seu agendamento' })).toBeVisible();
				await expect(ui(page).getByText(moneyBR(168.1), { exact: true })).toBeVisible();
				await expect(ui(page).getByText(/27.*23:00.*America\/Sao_Paulo/)).toBeVisible();
				await responsive(page, theme);
				await ui(page).getByRole('button', { name: 'Confirmar agendamento', exact: true }).click();
				await expect(ui(page).getByRole('heading', { name: 'Agendamento confirmado!' })).toBeVisible();
				await expectMessage(page, '[BOOKING COMPLETE]', 'Agendamento confirmado: DEMO-CONF-1');
				const booking = await callsFor(page, 'book_appointment');
				expect(booking).toHaveLength(1);
				expect(booking[0].arguments).toMatchObject({
					appointmentDate: '2026-10-27',
					appointmentTime: '23:00',
					dealerId: 'TM1',
					vehicle: { odometer: { value: 12000, uom: 'km' } },
					serviceOperations: [
						{ opCodeID: 'OIL', price: 125.75 },
						{ opCodeID: 'TIRE', price: 42.35 },
					],
				});
				expect((await callsFor(page, 'get_service_operations'))[0].arguments).toMatchObject({
					mileage: 12000,
					mileageUnit: 'km',
				});
				expect((await callsFor(page, 'get_available_time_slots'))[0].arguments).toMatchObject({
					startDate: '2026-10-27',
					endDate: '2026-11-10',
				});
			});

			for (const widget of ['update-wizard', 'cancellation-wizard'] as const) {
				test(`${widget}: ajuda e confirmação preservam calendário e evento localizado`, async ({ page }) => {
					await open(page, widget, theme);
					await ui(page).getByRole('button', { name: 'Pedir ajuda', exact: true }).click();
					await expectMessage(
						page,
						widget === 'update-wizard' ? '[UPDATE WIZARD HELP]' : '[CANCELLATION WIZARD HELP]',
						'Não altere',
					);
					await expect(ui(page).getByText('Atendimento já encerrado')).toHaveCount(0);
					await ui(page)
						.getByRole('button', { name: /Troca de óleo.*Rodízio de pneus/ })
						.click();
					if (widget === 'update-wizard') {
						await ui(page)
							.getByRole('button', {
								name: 'Alterar Data e horário',
								exact: true,
							})
							.click();
						await expect(ui(page).getByRole('button', { name: 'Salvar', exact: true })).toBeDisabled();
						await ui(page)
							.getByRole('group', { name: 'Data', exact: true })
							.getByRole('button', { name: /27/ })
							.click();
						const times = ui(page).getByRole('group', {
							name: 'Horário',
							exact: true,
						});
						await expect(times.getByRole('button', { name: '21:00', exact: true })).toHaveCount(0);
						await times.getByRole('button', { name: '23:30', exact: true }).click();
						await ui(page).getByRole('button', { name: 'Salvar', exact: true }).click();
						await ui(page).getByRole('button', { name: 'Revisar alterações', exact: true }).click();
						await expect(ui(page).getByText(/23:30/)).toBeVisible();
						await responsive(page, theme);
						await ui(page)
							.getByRole('button', {
								name: 'Confirmar alterações',
								exact: true,
							})
							.click();
						await expect(ui(page).getByRole('heading', { name: 'Agendamento alterado' })).toBeVisible();
						await expectMessage(page, '[UPDATE COMPLETE]', 'O agendamento DEMO-APPT-1 foi alterado.');
						expect((await callsFor(page, 'update_appointment')).map((call) => call.arguments)).toEqual([
							{
								appointmentId: 'DEMO-APPT-1',
								dealerId: 'TM1',
								updates: {
									appointmentDate: '2026-10-27',
									appointmentTime: '23:30',
								},
							},
						]);
						expect((await callsFor(page, 'get_available_time_slots'))[0].arguments).toMatchObject({
							startDate: '2026-10-27',
							endDate: '2026-11-10',
						});
					} else {
						await expect(ui(page).getByRole('heading', { name: 'Revisar cancelamento' })).toBeVisible();
						await expect(ui(page).getByText(moneyBR(168.1), { exact: true })).toBeVisible();
						await responsive(page, theme);
						await ui(page)
							.getByRole('button', {
								name: 'Cancelar agendamento permanentemente',
								exact: true,
							})
							.click();
						await expect(ui(page).getByRole('heading', { name: 'Agendamento cancelado' })).toBeVisible();
						await expectMessage(page, '[CANCELLATION COMPLETE]', 'O agendamento DEMO-APPT-1 foi cancelado.');
						expect((await callsFor(page, 'cancel_appointment')).map((call) => call.arguments)).toEqual([
							{
								appointmentId: 'DEMO-APPT-1',
								dealerId: 'TM1',
								vin: vehicle.vin,
							},
						]);
					}
				});
			}

			test('listas reais: odômetro km, preços BRL com centavos e distância sem conversão dupla', async ({ page }) => {
				await open(page, 'vehicle-list', theme);
				await expect(ui(page).getByText('12.000 km', { exact: true })).toBeVisible();
				await ui(page)
					.getByRole('button', {
						name: 'Consultar serviços para 2026 Example Motors Kestrix',
						exact: true,
					})
					.click();
				await expect.poll(async () => (await host(page)).messages[0]?.content[0]?.text).toContain('12.000 km');
				await responsive(page, theme);
				await page.goto(`/scheduler.html?widget=service-list&theme=${theme}`);
				await expect(ui(page).getByText(moneyBR(125.75), { exact: true })).toBeVisible();
				await expect(ui(page).getByText(moneyBR(42.35), { exact: true })).toBeVisible();
				await expect(ui(page).getByText(/Est\. Price|Maintenance|Labor/)).toHaveCount(0);
				await responsive(page, theme);
				await page.goto(`/scheduler.html?widget=dealer-list&theme=${theme}`);
				await expect(ui(page).getByText('2,5 km', { exact: true })).toBeVisible();
				await ui(page)
					.getByRole('button', {
						name: 'Como chegar a Example Motors Centro',
						exact: true,
					})
					.click();
				await expect
					.poll(async () => (await host(page)).links)
					.toEqual([
						`https://www.google.com/maps/search/?api=1&query=${dealer.position.latitude},${dealer.position.longitude}`,
					]);
				await responsive(page, theme);
			});
		});
	}
}

test('host en-US altera UI e _meta das chamadas posteriores sem alterar mercado BR', async ({ page }) => {
	await open(page, 'booking-wizard', 'light');
	await toBookingServices(page);
	await page.evaluate(() => (window as unknown as { schedulerHost: Host }).schedulerHost.setLocale('en-US'));
	await expect(ui(page).getByRole('heading', { name: 'Select services' })).toBeVisible();
	await expect(ui(page).getByText('R$125.75', { exact: true })).toBeVisible();
	await ui(page)
		.getByRole('button', {
			name: 'Troca de óleo R$125.75 Approximately 30 min',
			exact: true,
		})
		.click();
	await ui(page)
		.getByRole('button', { name: /Continue/ })
		.click();
	await expect.poll(async () => (await callsFor(page, 'get_available_time_slots')).length).toBe(1);
	const call = (await callsFor(page, 'get_available_time_slots'))[0];
	expect(call._meta).toMatchObject({ 'openai/locale': 'en-US' });
	expect(call.arguments).toMatchObject({
		startDate: '2026-10-27',
		endDate: '2026-11-10',
	});
});

for (const widget of ['booking-wizard', 'update-wizard', 'cancellation-wizard'] as const) {
	test(`${widget}: conversa em português vence host inglês e deploy espanhol`, async ({ page }) => {
		await open(page, widget, 'light', '&locale=en-US&forcedLocale=es-MX&conversationLocale=pt-BR');
		await expect(
			ui(page).getByRole('heading', {
				name: widget === 'booking-wizard' ? 'Selecione seu veículo' : 'Selecione o agendamento',
			}),
		).toBeVisible();
		await page.evaluate(() => (window as unknown as { schedulerHost: Host }).schedulerHost.setLocale('en-US'));
		if (widget === 'booking-wizard') await toBookingServices(page);
		const callName = widget === 'booking-wizard' ? 'get_service_operations' : 'get_appointments';
		await expect.poll(async () => (await callsFor(page, callName)).length).toBeGreaterThan(0);
		const call = (await callsFor(page, callName))[0];
		expect(call._meta).toMatchObject({
			'openai/locale': 'pt-BR',
			'openauto/conversationLocale': 'pt-BR',
		});
	});
}

test('override obrigatório pt-BR vence idioma en-US do host', async ({ page }) => {
	await open(page, 'booking-wizard', 'dark', '&locale=en-US&forcedLocale=pt-BR');
	await expect(ui(page).getByRole('heading', { name: 'Selecione seu veículo' })).toBeVisible();
	await page.evaluate(() => (window as unknown as { schedulerHost: Host }).schedulerHost.setLocale('es-MX'));
	await expect(ui(page).getByRole('heading', { name: 'Selecione seu veículo' })).toBeVisible();
});

for (const widget of ['vehicle-list', 'service-list', 'dealer-list'] as const) {
	test(`${widget}: estado vazio em português`, async ({ page }) => {
		await open(page, widget, 'light', '&state=empty');
		await expect(
			ui(page)
				.getByText(/Nenhum|Nenhuma/)
				.first(),
		).toBeVisible();
		await expect(ui(page).getByText(/No vehicles|No services|No dealers/)).toHaveCount(0);
	});
}

for (const [locale, heading] of [
	['en-US', 'Select your vehicle'],
	['es-MX', 'Selecciona tu vehículo'],
] as const) {
	test(`conversation ${locale} overrides Portuguese host`, async ({ page }) => {
		await open(page, 'booking-wizard', 'light', `&locale=pt-BR&forcedLocale=pt-BR&conversationLocale=${locale}`);
		await expect(ui(page).getByRole('heading', { name: heading })).toBeVisible();
	});
}

for (const [widget, portuguese, english] of [
	['vehicle-list', 'Nenhum veículo cadastrado', 'No vehicles on file'],
	['service-list', 'Nenhum serviço disponível', 'No services available'],
	['dealer-list', 'Nenhuma concessionária encontrada', 'No dealers found'],
] as const) {
	for (const [locale, label] of [
		['pt-BR', portuguese],
		['en-US', english],
	]) {
		test(`${widget}: fresh ${locale} conversation with English host`, async ({ page }) => {
			await open(
				page,
				widget,
				'light',
				`&state=empty&locale=en-US&forcedLocale=es-MX&conversationLocale=${locale}&resultLocaleOnly=true`,
			);
			await expect(ui(page).getByText(label, { exact: true })).toBeVisible();
		});
	}
}
