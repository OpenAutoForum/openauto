/**
 * Open Auto Standard — Capabilities Bounded Context (domain types)
 *
 * [Open Auto type] — no STAR equivalent; describes the assistant's own tool surface.
 */

import { z } from 'zod';

export const CapabilityEntrySchema = z
	.object({
		resource: z.string().describe('Resource domain identifier, e.g. "vehicle_catalog".'),
		description: z.string().describe('Human-readable description of what this capability covers.'),
		tools: z.array(z.string()).describe('MCP tool names that back this capability.'),
	})
	.describe('[Open Auto type] A single resource capability — its domain, description, and backing tools.')
	.meta({ id: 'CapabilityEntry' });

export type CapabilityEntry = z.infer<typeof CapabilityEntrySchema>;
