# @openautoforum/brand-pack

Brand pack contract for [Open Auto](https://github.com/OpenAutoForum/openauto): the config schema, provider interfaces and helpers that turn a brand's configuration and data into something the Open Auto server can serve.

Requires Node.js 24 or newer. Zod 4 is a peer dependency.

## Install

```bash
npm install @openautoforum/brand-pack zod
```

## Usage

```ts
import { defineBrandPack, fromData } from '@openautoforum/brand-pack';

export default defineBrandPack({
	apiVersion: 1,
	config: {
		id: 'sample-motors',
		name: 'Sample Motors',
		kind: 'oem',
		modules: ['inventory'],
		defaultLocale: 'en-US',
		locales: ['en-US'],
		market: { country: 'US', currency: 'USD', distanceUnit: 'mi', odometerUnit: 'mi', timezone: 'America/Chicago' },
		theme, // colors and optional logo; see the pack guide for every field
	},
	providers: fromData({ dealers, inventory }, { defaultLocale: 'en-US' }),
});
```

- `BrandPackConfigSchema` validates the config; `loadBrandPack` validates a whole pack and checks that each enabled module has its providers.
- `fromData` builds providers from plain arrays; implement `CustomerProvider`, `DealerProvider`, `InventoryProvider`, `CatalogProvider` and the others yourself when data lives elsewhere.
- Pack locales must use a language the server has UI text for: `SUPPORTED_LANGUAGES` (`en`, `es`, `pt`).

Use only fictional or properly licensed data in a pack you publish.

## More

- [Create a brand pack](https://github.com/OpenAutoForum/openauto/blob/main/docs/create-a-pack.md)
- [Fictional example pack](https://www.npmjs.com/package/@openautoforum/example-oem)
- [Repository](https://github.com/OpenAutoForum/openauto)
