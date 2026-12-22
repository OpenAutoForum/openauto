# @openautoforum/example-oem

A fictional OEM brand pack for [Open Auto](https://github.com/OpenAutoForum/openauto): **Kestrel Motors**, with invented customers, vehicles, dealers, inventory and catalog. It is the default pack of `openauto start` and a template for your own pack.

Kestrel Motors does not exist. All names, addresses, phone numbers and prices are invented demo data; dealer ZIP codes and coordinates are real public geography so that distance search works.

## Use it

```bash
npx @openautoforum/cli start                         # this pack is the default
npx @openautoforum/cli pack validate @openautoforum/example-oem
```

Or load it in code:

```ts
import pack from '@openautoforum/example-oem';
import { createApp } from '@openautoforum/server';

const { app } = await createApp(pack, { baseUrl: 'http://localhost:3200' });
```

To build your own pack, copy this package's `package.json`, build setup and `src/pack.ts`, then follow the [pack guide](https://github.com/OpenAutoForum/openauto/blob/main/docs/create-a-pack.md).

Requires Node.js 24 or newer.
