import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
	test(`Brazilian contact can recover validation errors, return, and complete a simulation at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await page.addInitScript(() => {
			window.__OPEN_AUTO_CONFIG__ = { locale: 'pt-BR' };
		});
		await page.goto('/');
		await page.getByRole('button', { name: 'Simular contato', exact: true }).click();
		const back = page.getByRole('button', {
			name: 'Voltar ao veículo',
			exact: true,
		});
		await expect(back).toBeFocused();
		await back.click();
		await expect(page.getByRole('heading', { name: 'Demo Vehicle', exact: true })).toBeVisible();
		await page.getByRole('button', { name: 'Simular contato', exact: true }).click();
		const submit = page.getByRole('button', {
			name: 'Concluir simulação',
			exact: true,
		});
		await submit.click();
		await expect(page.getByLabel('Nome', { exact: true })).toBeFocused();
		const zip = page.getByLabel('CEP', { exact: true });
		await expect(zip).toHaveAttribute('aria-invalid', 'true');
		await expect(zip).toHaveAccessibleDescription('Informe um CEP válido com 8 dígitos');
		await page.getByLabel('Nome', { exact: true }).fill('Pessoa');
		await page.getByLabel('Sobrenome', { exact: true }).fill('Demo');
		await zip.fill('01310-100');
		await page.getByRole('radio', { name: 'Telefone', exact: true }).check();
		const email = page.getByRole('textbox', {
			name: 'Endereço de e-mail (opcional)',
			exact: true,
		});
		await expect(email).toHaveAttribute('aria-required', 'false');
		await page.getByRole('textbox', { name: 'Telefone', exact: true }).fill('(11) 99999-0000');
		await page.getByRole('checkbox').check();
		await submit.click();
		await expect(
			page.getByRole('heading', {
				name: 'Simulação de contato concluída',
				exact: true,
			}),
		).toBeVisible();
		await expect(page.getByText(/Nenhuma solicitação foi enviada/)).toBeVisible();
		await expect(page.getByTestId('submitted-zip')).toHaveText('01310100');
		await page.getByRole('button', { name: 'Voltar ao inventário', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Fixture inventory results' })).toBeVisible();
	});
}
