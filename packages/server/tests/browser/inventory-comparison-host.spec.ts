import { expect, test } from '@playwright/test';

test('comparison waits for fullscreen, remains open on the list route, and restores inline on Escape or host close', async ({
	page,
}) => {
	await page.setViewportSize({ width: 593, height: 779 });
	await page.goto('/?comparison-host');
	await page.getByRole('button', { name: 'List', exact: true }).click();
	const selections = page.getByRole('checkbox', { name: /Select to compare/ });
	await selections.nth(0).check();
	await selections.nth(1).check();
	const trigger = page.getByRole('button', {
		name: 'Compare (2/3)',
		exact: true,
	});
	const dialog = page.getByRole('dialog', {
		name: 'Compare selected listings',
	});
	await trigger.click();
	await expect(page.getByTestId('host-mode-calls')).toHaveText('["fullscreen"]');
	await expect(dialog).not.toBeVisible();
	await page.getByTestId('host-complete-fullscreen').evaluate((button) => (button as HTMLButtonElement).click());
	await expect(dialog).toBeVisible();
	await expect(page.getByTestId('host-mode')).toHaveText('fullscreen');
	await expect(page.getByTestId('host-mode-calls')).toHaveText('["fullscreen"]');
	await page.keyboard.press('Escape');
	await expect(dialog).not.toBeVisible();
	await expect(page.getByTestId('host-mode')).toHaveText('inline');
	await expect(trigger).toBeFocused();
	await trigger.click();
	await expect(page.getByTestId('host-mode-calls')).toHaveText('["fullscreen","inline","fullscreen"]');
	await page.getByTestId('host-complete-fullscreen').evaluate((button) => (button as HTMLButtonElement).click());
	await expect(dialog).toBeVisible();
	await page.getByTestId('host-close-fullscreen').evaluate((button) => (button as HTMLButtonElement).click());
	await expect(dialog).not.toBeVisible();
	await expect(trigger).toBeFocused();
	await expect(selections.nth(0)).toBeChecked();
	await expect(selections.nth(1)).toBeChecked();
});

test('asking about selected listings keeps failures accessible in comparison and reveals chat after success', async ({
	page,
}) => {
	await page.setViewportSize({ width: 593, height: 779 });
	await page.goto('/?comparison-host');
	await page.getByRole('button', { name: 'List', exact: true }).click();
	const selections = page.getByRole('checkbox', { name: /Select to compare/ });
	await selections.nth(0).check();
	await selections.nth(1).check();
	await page.getByRole('button', { name: 'Compare (2/3)', exact: true }).click();
	await expect(page.getByTestId('host-mode-calls')).toHaveText('["fullscreen"]');
	await page.getByTestId('host-complete-fullscreen').evaluate((button) => (button as HTMLButtonElement).click());
	const dialog = page.getByRole('dialog', {
		name: 'Compare selected listings',
	});
	await expect(dialog).toBeVisible();
	await page.getByTestId('host-fail-next-message').evaluate((button) => (button as HTMLButtonElement).click());
	const ask = dialog.getByRole('button', {
		name: 'Ask in chat about selected listings',
		exact: true,
	});
	await ask.click();
	await expect(dialog.getByRole('alert')).toContainText('Could not open the conversation');
	await expect(page.getByTestId('host-mode')).toHaveText('fullscreen');
	await expect(page.getByTestId('host-messages')).toHaveText('[]');
	await page.getByTestId('host-reject-next-message').evaluate((button) => (button as HTMLButtonElement).click());
	await ask.click();
	await expect(dialog.getByRole('alert')).toContainText('Could not open the conversation');
	await expect(page.getByTestId('host-mode')).toHaveText('fullscreen');
	await expect(page.getByTestId('host-messages')).toHaveText('[]');
	await ask.click();
	await expect(dialog).not.toBeVisible();
	await expect(page.getByTestId('host-mode')).toHaveText('inline');
	await expect(page.getByTestId('host-messages')).toContainText('Vehicle 1');
	await expect(page.getByTestId('host-messages')).toContainText('Vehicle 2');
	await expect(selections.nth(0)).toBeChecked();
	await expect(selections.nth(1)).toBeChecked();
});
