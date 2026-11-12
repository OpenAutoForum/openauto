import { expect, test } from '@playwright/test';

test('advanced filters keep a draft until apply, cancel and Escape restore focus', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 779 });
	await page.goto('/?inventory&regional');
	const trigger = page.getByRole('button', { name: /Mais filtros/ });
	const dialog = page.getByRole('dialog');
	const request = page.getByTestId('request');
	await trigger.click();
	await expect(dialog).toBeVisible();
	await dialog.getByRole('textbox', { name: /Orçamento máximo personalizado/ }).fill('100.000,50');
	await expect(request).not.toContainText('maxPrice');
	await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
	await expect(dialog).not.toBeVisible();
	await expect(trigger).toBeFocused();
	await trigger.click();
	await expect(dialog.getByRole('textbox', { name: /Orçamento máximo personalizado/ })).toHaveValue('');
	await page.keyboard.press('Escape');
	await expect(dialog).not.toBeVisible();
	await expect(trigger).toBeFocused();
	await trigger.click();
	await dialog.getByRole('textbox', { name: /Orçamento máximo personalizado/ }).fill('100.000,50');
	await dialog.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
	await expect(dialog).not.toBeVisible();
	await expect(request).toContainText('"maxPrice":100000.5');
	expect(JSON.parse((await request.textContent()) ?? '{}')).toMatchObject({
		latitude: -23.5505,
		longitude: -46.6333,
		distanceUnit: 'KILOMETERS',
	});
});

test('empty inventory offers a targeted price recovery without changing geography', async ({ page }) => {
	await page.goto('/?inventory&regional');
	const trigger = page.getByRole('button', { name: /Mais filtros/ });
	await trigger.click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('textbox', { name: /Orçamento máximo personalizado/ }).fill('1');
	await dialog.getByRole('button', { name: 'Aplicar filtros' }).click();
	await page.getByRole('button', { name: 'Remover limite de preço', exact: true }).click();
	await expect(page.getByTestId('request')).not.toContainText('maxPrice');
	expect(JSON.parse((await page.getByTestId('request').textContent()) ?? '{}')).toMatchObject({
		latitude: -23.5505,
		longitude: -46.6333,
	});
});

test('invalid locale amounts and inverted price ranges block the advanced search', async ({ page }) => {
	await page.goto('/?inventory');
	await page.getByRole('button', { name: /More filters/ }).click();
	const dialog = page.getByRole('dialog');
	const budget = dialog.getByRole('textbox', { name: /Custom maximum budget/ });
	await budget.fill('10.000,50');
	await dialog.getByRole('button', { name: 'Apply filters', exact: true }).click();
	await expect(dialog).toBeVisible();
	await expect(budget).toHaveAttribute('aria-invalid', 'true');
	await expect(dialog.getByRole('alert')).toContainText('Enter a valid amount');
	await budget.fill('9,999.99');
	await dialog.getByRole('button', { name: 'Apply filters', exact: true }).click();
	await expect(dialog.getByRole('alert')).toContainText('applied minimum price');
	await expect(page.getByTestId('request')).not.toContainText('maxPrice');
	await budget.fill('10,000.00');
	await dialog.getByRole('button', { name: 'Apply filters', exact: true }).click();
	await expect(dialog).not.toBeVisible();
	await expect(page.getByTestId('request')).toContainText('"maxPrice":10000');
});
