# @openauto/server

The [Open Auto](https://github.com/OpenAutoForum/openauto) MCP server core: service scheduling, inventory search and product comparison as MCP tools and interactive widgets, plus a mock OAuth server, all driven by the active brand pack.

Most users run it through the CLI: `npx @openauto/cli start` (see [`@openauto/cli`](https://www.npmjs.com/package/@openauto/cli)). Use this package directly to embed the server in your own Node.js process.

Requires Node.js 22.13 or newer.

## Install

```bash
npm install @openauto/server @openauto/example-oem @hono/node-server
```

## Usage

```ts
import { serve } from '@hono/node-server';
import pack from '@openauto/example-oem';
import { createApp } from '@openauto/server';

const { app } = await createApp(pack, { baseUrl: 'http://localhost:3200' });
serve({ fetch: app.fetch, port: 3200, hostname: '127.0.0.1' });
```

The MCP endpoint is `/mcp`. `createApp` takes a `RuntimeConfig` (`baseUrl`, `modules`, `locale`, `jwtSecret`, …); `runtimeConfigFromEnv()` builds one from environment variables. Set `jwtSecret` for anything reachable by others: the default is a public demo value.

## Conformance suite

`@openauto/server/conformance` drives the real tools against a brand pack and checks the outputs against the published schemas. Run it with Vitest:

```ts
import { describeConformance } from '@openauto/server/conformance';
import pack from './pack.js';

describeConformance('my pack', pack);
```

For pack-specific assertions, `createInMemoryClient(pack, runtime?)` returns a connected MCP `client`, `signIn(customerId, scopes?)` to call tools as a demo customer, `signOut()` to call them anonymously again, and `close()`:

```ts
import { createInMemoryClient } from '@openauto/server/conformance';

const { client, signIn, close } = await createInMemoryClient(pack, { dealerSearchScope: 'unlimited' });
signIn('customer-1');
const result = await client.callTool({ name: 'get_customer_vehicles', arguments: {} });
await close();
```

The mock OAuth server is **not a production identity provider**.

## More

- [Repository and documentation](https://github.com/OpenAutoForum/openauto)
- [Create a brand pack](https://github.com/OpenAutoForum/openauto/blob/main/docs/create-a-pack.md)
