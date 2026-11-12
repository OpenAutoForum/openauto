/**
 * Capabilities — Operation Contracts
 *
 * Input and output envelope schemas for the get_system_capabilities tool.
 *
 * These are transport-agnostic operation contracts — they define
 * what goes in and what comes out, independent of MCP, REST, or
 * any other protocol.
 *
 * @internal — no .meta({ id }) needed per AGENTS.md
 */

import { z } from 'zod';
import { CapabilityEntrySchema } from './types.js';

// ── get_system_capabilities ──────────────────────────────────────────

export const GetSystemCapabilitiesInputSchema = z.object({});

export type GetSystemCapabilitiesInput = z.infer<typeof GetSystemCapabilitiesInputSchema>;

export const GetSystemCapabilitiesOutputSchema = z.object({
	readable: z.array(CapabilityEntrySchema).describe('Read-only capability groups backed by query tools.'),
	writable: z.array(CapabilityEntrySchema).describe('Write capability groups backed by wizard tools.'),
	summary: z
		.object({
			canRead: z.array(z.string()).describe('Plain-language list of readable resources.'),
			canWrite: z.array(z.string()).describe('Plain-language list of writable resources.'),
			cannotModify: z.array(z.string()).describe('Plain-language list of resources the assistant cannot modify.'),
		})
		.describe('Plain-language capability summary for assistant instructions.'),
});

export type GetSystemCapabilitiesOutput = z.infer<typeof GetSystemCapabilitiesOutputSchema>;
