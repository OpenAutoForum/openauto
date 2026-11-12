/**
 * Open Auto Standard — Dealer Bounded Context — Domain Types
 *
 * Dealer, position, and dealer-service types in the Published Language.
 */

import { z } from 'zod';
import { DealerServiceTypeSchema, MetricValueSchema } from '../shared/index.js';

// ── Position ─────────────────────────────────────────────────────────

export const PositionSchema = z
	.object({
		latitude: z.number().describe('Open Auto uses number for client agent compatibility'),
		longitude: z.number().describe('Open Auto uses number for client agent compatibility'),
	})
	.describe('STAR inventory_vehicle — Position (system ids omitted). Note: STAR types lat/lng as strings.')
	.meta({ id: 'Position' });
export type Position = z.infer<typeof PositionSchema>;

// ── Dealer ───────────────────────────────────────────────────────────

export const DealerSchema = z
	.object({
		dealerId: z.string().describe('[Open Auto] Dealer identifier. STAR uses dealerId as path parameter.'),
		dealerName: z.string().describe('STAR DealerDetails.name'),
		website: z.string().url().describe('STAR DealerDetails.website').optional(),
		address: z.string().describe('STAR DealerDetails.address — full formatted address as single string').optional(),
		street: z.string().describe('STAR DealerDetails.street').optional(),
		city: z.string().describe('STAR DealerDetails.city').optional(),
		state: z.string().describe('STAR DealerDetails.state').optional(),
		country: z.string().describe('STAR DealerDetails.country').optional(),
		zip: z
			.string()
			.describe(
				'STAR DealerDetails.zip. Open Auto uses string; STAR uses number. Zip/postal codes are identifiers, not numeric values.',
			)
			.optional(),
		contactDetails: z.string().describe('STAR DealerDetails.contactDetails — phone number').optional(),
		addressTitle: z.string().describe('STAR DealerDetails.addressTitle — display name for location').optional(),
		position: PositionSchema.describe(
			'[Open Auto extension] Geo coordinates for map rendering and distance calc.',
		).optional(),
		distance: MetricValueSchema.describe('[Open Auto extension] Computed at query time from user location.').optional(),
	})
	.describe(
		'[Open Auto type] Consumer-facing dealer view. Fields sourced from STAR Service Scheduling DealerDetails where noted. Extensions marked.',
	)
	.meta({ id: 'Dealer' });
export type Dealer = z.infer<typeof DealerSchema>;

// ── DealerService ────────────────────────────────────────────────────

export const DealerServiceSchema = z
	.object({
		dealerServiceKey: z.string().optional(),
		dealerServiceType: DealerServiceTypeSchema.optional(),
		dealerServiceCodes: z.array(z.string()).optional(),
	})
	.describe('STAR party_identity — DealerService')
	.meta({ id: 'DealerService' });
export type DealerService = z.infer<typeof DealerServiceSchema>;
