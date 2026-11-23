import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.goto('/search-state.html');
});

test('a new unfiltered host search clears old filters and ignores an older widget response', async ({ page }) => {
	await expect(page.getByTestId('request')).toContainText('Kestrix');
	await page.getByRole('button', { name: 'Start pending search' }).click();
	await page.getByRole('button', { name: 'Host all makes' }).click();
	await expect(page.getByTestId('request')).toHaveText('{}');
	await expect(page.getByTestId('results')).toHaveText('all');
	await page.getByRole('button', { name: 'Complete pending search' }).click();
	await page.getByRole('button', { name: 'Inspect calls' }).click();
	await expect(page.getByTestId('calls')).toContainText('Example Motors');
	await expect(page.getByTestId('results')).toHaveText('all');
	await expect(page.getByTestId('request')).toHaveText('{}');
});

test('multiple makes remain selected and conflicting models are visible and removable', async ({ page }) => {
	await page.locator('.inventory-make-trigger').click();
	await page.getByRole('button', { name: 'Clear selection', exact: true }).click();
	await page.getByRole('checkbox', { name: /Example Motors/ }).check();
	await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
	await expect(page.getByTestId('request')).toContainText('Kestrix');
	await page.getByRole('button', { name: 'Remove filter Kestrix', exact: true }).click();
	await expect
		.poll(async () => JSON.parse((await page.getByTestId('request').textContent()) ?? '{}'))
		.toEqual({ makes: ['Example Motors'], trims: ['EX'], offset: 0 });
	await page.getByRole('button', { name: 'Remove filter EX', exact: true }).click();
	await expect(page.getByTestId('request')).toHaveText('{"makes":["Example Motors"],"offset":0}');
	await page.getByRole('button', { name: 'Host multiple makes' }).click();
	await page.locator('.inventory-make-trigger').click();
	await expect(page.getByRole('checkbox', { name: /Northgate Motors/ })).toBeChecked();
	await expect(page.getByRole('checkbox', { name: /Example Motors/ })).toBeChecked();
});

test('widget refinements reuse the effective account ZIP', async ({ page }) => {
	await page.getByRole('button', { name: 'Host profile search' }).click();
	await expect(page.getByTestId('request')).toHaveText('{"postalCode":"97701"}');
	await page.locator('.inventory-make-trigger').click();
	await page.getByRole('button', { name: 'Clear selection', exact: true }).click();
	await page.getByRole('checkbox', { name: /Example Motors/ }).check();
	await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
	await page.getByRole('button', { name: 'Inspect calls' }).click();
	await expect(page.getByTestId('calls')).toHaveText('[{"postalCode":"97701","makes":["Example Motors"],"offset":0}]');
});

test('forwards host estimates as metadata rather than an explicit user location', async ({ page }) => {
	await page.getByRole('button', { name: 'Host all makes' }).click();
	await expect(page.getByTestId('request')).toHaveText('{}');
	await page.getByRole('button', { name: 'Refresh', exact: true }).click();
	await page.getByRole('button', { name: 'Inspect calls' }).click();
	await expect(page.getByTestId('calls')).toHaveText('[{"offset":0}]');
	await expect(page.getByTestId('metadata')).toHaveText('[{"openai/userLocation":{"latitude":1,"longitude":2}}]');
});

test('load more reuses confirmed filters and appends each vehicle only once without resetting exploration', async ({
	page,
}) => {
	await page.getByRole('button', { name: 'Host paginated search', exact: true }).click();
	await expect(page.getByTestId('results')).toHaveText('first,shared');
	const generation = await page.getByTestId('generation').textContent();
	await page.getByRole('button', { name: 'Load more', exact: true }).click();
	await expect(page.getByTestId('results')).toHaveText('first,shared,next');
	await expect(page.getByTestId('generation')).toHaveText(generation ?? '');
	await page.getByRole('button', { name: 'Inspect calls', exact: true }).click();
	const calls = JSON.parse((await page.getByTestId('calls').textContent()) ?? '');
	expect(calls).toEqual([
		{
			makes: ['Northgate Motors'],
			models: ['Kestrix'],
			maxPrice: 30000,
			postalCode: '97701',
			sortBy: 'PRICE_ASC',
			offset: 2,
			limit: 2,
		},
	]);
	await page.getByRole('button', { name: 'Load more', exact: true }).click();
	await page.getByRole('button', { name: 'Inspect calls', exact: true }).click();
	expect(JSON.parse((await page.getByTestId('calls').textContent()) ?? '')).toHaveLength(1);
});

test('a host search supersedes an in-flight next page and discards its late results', async ({ page }) => {
	await page.getByRole('button', { name: 'Host paginated search', exact: true }).click();
	await page.getByRole('button', { name: 'Start pending page', exact: true }).click();
	await expect(page.getByTestId('loading')).toHaveText('true');
	await page.getByRole('button', { name: 'Host all makes', exact: true }).click();
	await expect(page.getByTestId('results')).toHaveText('all');
	await expect(page.getByTestId('loading')).toHaveText('false');
	await page.getByRole('button', { name: 'Complete pending search', exact: true }).click();
	await expect(page.getByTestId('results')).toHaveText('all');
	await expect(page.getByTestId('request')).toHaveText('{}');
	await expect(page.getByTestId('error')).toBeEmpty();
	await page.getByRole('button', { name: 'Retry search', exact: true }).click();
	await page.getByRole('button', { name: 'Inspect calls', exact: true }).click();
	expect(JSON.parse((await page.getByTestId('calls').textContent()) ?? '')).toHaveLength(1);
});

test('failed refinement preserves confirmed results and retry repeats the failed intention', async ({ page }) => {
	await page.getByRole('button', { name: 'Host paginated search', exact: true }).click();
	await page.getByRole('button', { name: 'Fail refinement', exact: true }).click();
	await expect(page.getByTestId('error')).toHaveText('Simulated search failure');
	await expect(page.getByTestId('results')).toHaveText('first,shared');
	await expect(page.getByTestId('request')).toContainText('"maxPrice":30000');
	await page.getByRole('button', { name: 'Retry search', exact: true }).click();
	await expect(page.getByTestId('error')).toBeEmpty();
	await expect(page.getByTestId('results')).toHaveText('widget');
	await expect(page.getByTestId('request')).toContainText('"maxPrice":20000');
	await page.getByRole('button', { name: 'Inspect calls', exact: true }).click();
	const calls = JSON.parse((await page.getByTestId('calls').textContent()) ?? '');
	expect(calls).toHaveLength(2);
	expect(calls[1]).toEqual(calls[0]);
	expect(calls[1]).toMatchObject({
		maxPrice: 20000,
		offset: 0,
		postalCode: '97701',
		models: ['Kestrix'],
		sortBy: 'PRICE_ASC',
	});
});

test('failed next page keeps existing results and retry appends rather than replacing them', async ({ page }) => {
	await page.getByRole('button', { name: 'Host paginated search', exact: true }).click();
	await page.getByRole('button', { name: 'Fail next page', exact: true }).click();
	await expect(page.getByTestId('error')).toHaveText('Simulated search failure');
	await expect(page.getByTestId('results')).toHaveText('first,shared');
	await page.getByRole('button', { name: 'Retry search', exact: true }).click();
	await expect(page.getByTestId('results')).toHaveText('first,shared,next');
	await expect(page.getByTestId('error')).toBeEmpty();
	await page.getByRole('button', { name: 'Inspect calls', exact: true }).click();
	const calls = JSON.parse((await page.getByTestId('calls').textContent()) ?? '');
	expect(calls).toHaveLength(2);
	expect(calls[1]).toEqual(calls[0]);
	expect(calls[1]).toMatchObject({ offset: 2, limit: 2, maxPrice: 30000 });
});
