<a href="../README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="../.github/assets/brand/logo-white.svg"><img src="../.github/assets/brand/logo-black.svg" alt="Open Auto" width="160"></picture></a>

# Create a brand pack

A brand pack is an ES module whose default export describes one brand: configuration (name, locales, market, theme, notices, policy) plus **providers** that supply data. `@openautoforum/example-oem` (`packs/example-oem`) is the template; this guide walks through it. To have a coding agent do all of this for you, use [create-a-demo-prompt.md](create-a-demo-prompt.md).

A pack is a normal npm package. Its `package.json` needs `"type": "module"` and an `exports` map whose `.` entry points at the built `dist/index.js` (copy `packs/example-oem/package.json` and its build setup). Depend on `@openautoforum/brand-pack` and `@openautoforum/cli` (it provides the `openauto` command used below, run with `npx openauto`); add `@openautoforum/server`, `vitest` and `@openautoforum/standards` as dev dependencies for the conformance test.

**Before the packages are on npm**, install them from a local registry. In a checkout of this repository:

```bash
pnpm install
pnpm registry:local    # starts a local npm registry on http://localhost:4873
pnpm publish:local     # publishes the current @openautoforum/* packages to it under the `local` tag
```

Then, in your pack, create `.npmrc` with the line `@openautoforum:registry=http://localhost:4873` and use `local` as the version of every `@openautoforum/*` dependency (for example `"@openautoforum/brand-pack": "local"`). Run `pnpm publish:local` again whenever you pull new core changes, then reinstall in the pack.

## The shape

`packs/example-oem/src/pack.ts`, abridged:

```ts
import { fileURLToPath } from 'node:url';
import { type BrandPackConfigInput, defineBrandPack, fromData } from '@openautoforum/brand-pack';

const config: BrandPackConfigInput = {
	id: 'kestrel-motors', // lowercase letters, digits and dashes
	name: 'Kestrel Motors',
	kind: 'oem', // 'oem' (single make) or 'retailer' (multi-make)
	modules: ['serviceScheduler', 'inventory', 'productComparison'],
	defaultLocale: 'en-US',
	locales: ['en-US', 'pt-BR'], // must include defaultLocale
	market: { country: 'US', currency: 'USD', distanceUnit: 'mi', odometerUnit: 'mi', timezone: 'America/Denver' },
	notices: {
		oauth: { 'en-US': 'Demo sign-in. All accounts and vehicles are invented demo data.' },
		widget: { 'en-US': 'This brand is fictional. Everything shown here is invented demo data.' },
	},
	server: { name: 'kestrel-open-auto', title: 'Kestrel Motors Assistant', description: 'Demo assistant.' },
	theme: {
		primaryColor: '#14532d',
		accentColor: '#f59e0b',
		logoUrl: '/pack-assets/logo.svg',
		logoAltText: 'Kestrel Motors',
		css: { light: {}, dark: {} },
	},
};

export default defineBrandPack({
	apiVersion: 1,
	config,
	providers: fromData({ customers, vehicles, dealers, inventory, catalog }, { defaultLocale: 'en-US' }),
	assetsDir: fileURLToPath(new URL('../assets', import.meta.url)),
});
```

`defineBrandPack` is an identity helper that gives you type inference. `apiVersion` must be `1`.

## Config fields

| Field | Notes |
| --- | --- |
| `modules` | Any of `serviceScheduler`, `inventory`, `productComparison`. Each module needs providers: `serviceScheduler` needs `customers`, `dealers`, `service`; `inventory` needs `inventory`, `dealers`; `productComparison` needs `catalog`. Loading fails with a message naming the module and the missing provider. |
| `ownedVehicles` | Defaults to `true`. Set `false` when the pack has no customer-owned vehicle records: the customer profile stays, but `get_customer_vehicles`, `get_vehicle_details` and the vehicle-list widget are neither registered nor listed by `get_system_capabilities`, and OAuth metadata does not advertise the `vehicles` scope (`scheduling` is advertised only with `serviceScheduler`). Without `serviceScheduler` the profile offers shopping follow-ups instead of scheduling ones. `serviceScheduler` then fails validation, since it books service for an owned vehicle. |
| `locales`, `defaultLocale` | BCP 47 codes whose language is one the server has UI text for: `en`, `es` or `pt` (exported as `SUPPORTED_LANGUAGES` from `@openautoforum/brand-pack`). Region variants such as `pt-PT` or `es-ES` are accepted and use the `pt-BR` or `es-MX` messages. Any other language fails `pack validate` and pack loading. Localized strings (`notices`, catalog features) fall back to `defaultLocale`, then to the first available value. |
| `market` | Country, currency, distance and odometer units (`mi` or `km`), IANA timezone. |
| `theme` | Colors, optional logo, and `css.light` / `css.dark` variable overrides for widgets. |
| `notices` | Localized `oauth`, `widget`, `inventory` and `simulatedInventory` disclaimers. |
| `policy` | Server-side only; never sent to the browser. `inventoryPriceType` (`byProductState`, `LIST`, `MSRP`, `RETAIL`), `applyCatalogConstraintToInventory`, `productCatalogConstraint`, and `instructions` addenda (`all`, `inventory`, `serviceScheduler`, `productComparison`). |
| `imageOrigins` | Extra https origins your widgets may load images from. Images served by the pack itself need no entry. |
| `inventorySnapshot` | Optional `{ asOf, listingHost }`, shown when inventory is a dated snapshot. |
| `supportedCities` | Cities offered when searching for dealers. |
| `inventoryHighlights`, `makes`, `homeDeliveryCountry`, `server.icons`, `server.websiteUrl` | Optional; see `BrandPackConfigSchema` in `@openautoforum/brand-pack`. |

## Images: `/pack-assets/`

Put static files (logos, model images) in a directory and set `assetsDir` to its absolute path. The server serves it at `/pack-assets/*`, resolved against the server's base URL. Reference files from the pack by that path only:

```ts
logoUrl: '/pack-assets/logo.svg',
imageUrls: { 100000000000001: '/pack-assets/strata.svg' }, // catalog vehicleId -> image
```

Add the directory to the `files` array of your `package.json` so it is published.

## Data and `fromData`

`fromData(data, { defaultLocale })` builds providers from plain arrays. It creates a provider only when its data is present: `customers` and `vehicles` give `customers`, `dealers` gives `dealers`, `inventory` gives `inventory`, `catalog` gives `catalog`. The `service` provider is always created, using defaults for `services`, `advisors` and `transportOptions` unless you pass your own. `scheduling` (an in-memory store) and `identity` (demo users derived from customers) are supplied by the server when you omit them.

Provider data is not schema-checked when a pack loads or in `pack validate`; only the config is. Follow these conventions so the tools work and the data stays safe to publish:

- Use 5-character `dealerId` values and 17-character VINs. The tool input schemas require these lengths, so other values load fine but fail at the first tool call that uses them. The conformance suite (`@openautoforum/server/conformance`) calls the scheduling tools with a dealer and VIN from your data, so it surfaces a wrong length there.
- Use reserved example domains for email addresses (`@example.com`, `@example.org`) and clearly fictional names. This is a convention, not a validation rule. Never use real customer or dealer data.
- Keep STAR field names exact (`opCodeID`, `uom`, `serviceOperations`, `appointmentId`).

## Custom providers

When data lives elsewhere, implement the provider interfaces yourself. They are all async, so they can call a database or an API:

```ts
import { type BrandPackProviders, defineBrandPack } from '@openautoforum/brand-pack';

const inventory: NonNullable<BrandPackProviders['inventory']> = {
	list: async () => fetchStock(), // InventoryVehicle[]
	findByKey: async (vehicleKey) => (await fetchStock()).find((v) => v.vehicleKey === vehicleKey),
};
```

Available interfaces: `CustomerProvider`, `DealerProvider`, `InventoryProvider`, `CatalogProvider`, `ServiceProvider`, `SchedulingStore` and `IdentityProvider`. Mix freely: `providers: { ...fromData({ dealers }), inventory }`. `DealerProvider.postalCodeLocation(postalCode)` is optional: return approximate coordinates for postal codes in your market and `search_dealers` ranks dealers by distance from them instead of filtering on an exact dealer postal code. `cityLocation(city, state)` does the same for cities the built-in table does not know. Origin precedence: explicit `latitude`/`longitude` > a located postal code > a located city > the built-in city table. When coordinates are given, a postal code the pack can locate is neither the origin nor an exact filter; `exactPostalCode` always filters exactly.

## Validate

```bash
npx openauto pack validate ./dist/index.js
```

Prints a check mark when the config parses and every enabled module has its providers; otherwise it lists each problem with its config path. Build first: it checks the built module. A package name works too (`npx openauto pack validate @your-scope/your-pack`).

## Run the conformance suite

`@openautoforum/server/conformance` drives the real MCP tools against your pack and checks outputs against the published schemas. The whole test file:

```ts
import { describeConformance } from '@openautoforum/server/conformance';
import pack from './index.js';

describeConformance('my-pack', pack);
```

Save it as `src/conformance.test.ts` and run `vitest run`. Options (`modules`, `locales`) restrict the run.

## Run it

```bash
npx openauto start --pack ./dist/index.js              # local only, http://127.0.0.1:3200
npx openauto start --pack ./dist/index.js --tunnel     # public HTTPS URL for ChatGPT
```

`--pack` accepts a path or a package name resolvable from the current directory. Then run `npx openauto smoke <url>` and `npx openauto oauth-smoke <url>` against the printed URL.

You can also run your pack from a checkout of this repository, with auto-reload of the core: `pnpm dev --tunnel --pack /absolute/path/to/your-pack/dist/index.js`.
