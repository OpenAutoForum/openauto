# @openautoforum/server

The [Open Auto](https://github.com/OpenAutoForum/openauto) MCP server core: service scheduling, inventory search and product comparison as MCP tools and interactive widgets, plus a mock OAuth server, all driven by the active brand pack.

Most users run it through the CLI: `npx @openautoforum/cli start` (see [`@openautoforum/cli`](https://www.npmjs.com/package/@openautoforum/cli)). Use this package directly to embed the server in your own Node.js process.

Requires Node.js 24 or newer.

## Install

```bash
npm install @openautoforum/server @openautoforum/example-oem @hono/node-server
```

## Usage

```ts
import { serve } from '@hono/node-server';
import pack from '@openautoforum/example-oem';
import { createApp } from '@openautoforum/server';

const { app } = await createApp(pack, { baseUrl: 'http://localhost:3200' });
serve({ fetch: app.fetch, port: 3200, hostname: '127.0.0.1' });
```

The MCP endpoint is `/mcp`. `createApp` takes a `RuntimeConfig` (`baseUrl`, `modules`, `locale`, `jwtSecret`, …); `runtimeConfigFromEnv()` builds one from environment variables. Set `jwtSecret` for anything reachable by others: the default is a public demo value.

## Conformance suite

`@openautoforum/server/conformance` drives the real tools against a brand pack and checks the outputs against the published schemas. Run it with Vitest:

```ts
import { describeConformance } from '@openautoforum/server/conformance';
import pack from './pack.js';

describeConformance('my pack', pack);
```

For pack-specific assertions, `createInMemoryClient(pack, runtime?)` returns a connected MCP `client`, `signIn(customerId, scopes?)` to call tools as a demo customer, `signOut()` to call them anonymously again, and `close()`:

```ts
import { createInMemoryClient } from '@openautoforum/server/conformance';

const { client, signIn, close } = await createInMemoryClient(pack, { dealerSearchScope: 'unlimited' });
signIn('customer-1');
const result = await client.callTool({ name: 'get_customer_vehicles', arguments: {} });
await close();
```

The mock OAuth server is **not a production identity provider**.

## More

- [Repository and documentation](https://github.com/OpenAutoForum/openauto)
- [Create a brand pack](https://github.com/OpenAutoForum/openauto/blob/main/docs/create-a-pack.md)
