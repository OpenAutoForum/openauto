import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type MessageFormatElement, parse, TYPE } from '@formatjs/icu-messageformat-parser';
import { describe, expect, it } from 'vitest';
import { messages } from './IntlWrapper.js';

const LOCALES = ['en-US', 'es-MX', 'pt-BR'] as const;

function argumentNames(elements: MessageFormatElement[], names = new Set<string>()): Set<string> {
	for (const element of elements) {
		if (element.type === TYPE.literal || element.type === TYPE.pound) continue;
		names.add(element.value);
		if ('options' in element) {
			for (const option of Object.values(element.options)) argumentNames(option.value, names);
		}
		if (element.type === TYPE.tag) argumentNames(element.children, names);
	}
	return names;
}

describe('widget message catalogs', () => {
	it('ships exactly the supported locales', () => {
		expect(Object.keys(messages).sort()).toEqual([...LOCALES].sort());
	});

	it.each(LOCALES.filter((l) => l !== 'en-US'))('%s has exactly the en-US message IDs', (locale) => {
		const missing = Object.keys(messages['en-US']).filter((id) => !(id in messages[locale]));
		const extra = Object.keys(messages[locale]).filter((id) => !(id in messages['en-US']));
		expect({ missing, extra }).toEqual({ missing: [], extra: [] });
	});

	it.each(LOCALES)('%s messages are non-empty, valid ICU and use the en-US arguments', (locale) => {
		const problems: string[] = [];
		for (const [id, text] of Object.entries(messages[locale])) {
			if (!text.trim()) problems.push(`${id}: empty`);
			let args: string[];
			try {
				args = [...argumentNames(parse(text))].sort();
			} catch (error) {
				problems.push(`${id}: ${(error as Error).message}`);
				continue;
			}
			const source = messages['en-US'][id];
			if (source === undefined) continue;
			const expected = [...argumentNames(parse(source))].sort();
			if (args.join() !== expected.join()) problems.push(`${id}: arguments ${args} vs en-US ${expected}`);
		}
		expect(problems).toEqual([]);
	});

	it('every widget entry renders through IntlWrapper', () => {
		const root = join(import.meta.dirname, '..', '..');
		const entries = readdirSync(root, { withFileTypes: true })
			.filter((d) => d.isDirectory() && d.name !== 'shared')
			.map((d) => join(root, d.name, 'index.tsx'))
			.filter((file) => {
				try {
					readFileSync(file);
					return true;
				} catch {
					return false;
				}
			});
		expect(entries.length).toBeGreaterThan(0);
		const unwrapped = entries.filter((file) => !readFileSync(file, 'utf8').includes('IntlWrapper'));
		expect(unwrapped).toEqual([]);
	});
});

// Application-owned copy belongs in the catalogs: flags JSX text and accessibility/placeholder attributes written as
// literals in widget components. Provider data and brand names arrive as expressions, so they are not matched.
describe('widget components', () => {
	const JSX_TEXT = />\s*[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ,.'!?-]{2,}\s*</;
	const LITERAL_ATTR = /\b(aria-label|aria-description|placeholder|title|alt)=(?:"[A-Za-zÀ-ÿ]|\{\s*['`][A-Za-zÀ-ÿ])/;
	const SVG_TITLE = /<title>[^<{]+<\/title>/;

	function sources(dir: string): string[] {
		return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
			const path = join(dir, entry.name);
			if (entry.isDirectory()) return sources(path);
			return entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx') ? [path] : [];
		});
	}

	it('contain no hardcoded user-facing strings', () => {
		const root = join(import.meta.dirname, '..', '..');
		const found = sources(root).flatMap((file) =>
			readFileSync(file, 'utf8')
				.split('\n')
				.map((line, index) => ({ line, at: `${file.slice(root.length + 1)}:${index + 1}` }))
				.filter(({ line }) => JSX_TEXT.test(line) || LITERAL_ATTR.test(line) || SVG_TITLE.test(line))
				.map(({ line, at }) => `${at}: ${line.trim()}`),
		);
		expect(found).toEqual([]);
	});
});
