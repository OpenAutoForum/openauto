import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missingFonts } from './render-brand.mjs';

const REQUIRED = ['Bungee Hairline', 'Lato'];

test('no fonts are missing when every required family has a loaded face', () => {
	const faces = [
		{ family: '"Bungee Hairline"', status: 'loaded' },
		{ family: 'Lato', status: 'loaded' },
		{ family: 'Lato', status: 'unloaded' },
	];
	assert.deepEqual(missingFonts(faces, REQUIRED), []);
});

test('every family is missing when the stylesheet never loaded (no faces at all)', () => {
	assert.deepEqual(missingFonts([], REQUIRED), REQUIRED);
});

test('a family whose faces failed to load is missing', () => {
	const faces = [
		{ family: 'Bungee Hairline', status: 'error' },
		{ family: 'Lato', status: 'loaded' },
	];
	assert.deepEqual(missingFonts(faces, REQUIRED), ['Bungee Hairline']);
});
