import type { ComparisonCategory } from '@openautoforum/standards/comparison';
import { cn, useMCPApp } from '../../shared';
import { Badge, Button } from '../../shared/components/ui';
import { formatComparisonPrice, getComparisonCurrency, useComparisonCopy } from '../copy.js';
import { FOCUS_FEATURE_HINTS, type VehicleCardProps } from '../types';

function pickFeatureValue(
	category: ComparisonCategory,
	vehicleId: string,
): { feature: string; value: string } | undefined {
	const hints = FOCUS_FEATURE_HINTS[category.category] ?? [];
	for (const hint of hints) {
		const match = category.features.find((f) => f.feature.toLowerCase().includes(hint.toLowerCase()));
		if (match) {
			const val = match.values.find((v) => v.vehicleId === vehicleId);
			if (val) return { feature: match.feature, value: val.content };
		}
	}
	for (const feat of category.features) {
		const val = feat.values.find((v) => v.vehicleId === vehicleId);
		if (val) return { feature: feat.feature, value: val.content };
	}
	return undefined;
}

export function VehicleCard({ vehicle, categories, focusCategories, className, style }: VehicleCardProps) {
	const mcp = useMCPApp();
	const { locale, text } = useComparisonCopy();

	const handleViewInventory = async () => {
		if (!mcp.app) return;
		await mcp.app.sendMessage({
			role: 'user',
			content: [
				{
					type: 'text',
					text: text.inventoryFor(`${vehicle.modelYear} ${vehicle.make} ${vehicle.model} ${vehicle.trimName}`),
				},
			],
		});
	};

	const specRows = focusCategories
		.map((slug) => {
			const cat = categories.find((c) => c.category === slug);
			if (!cat) return null;
			const picked = pickFeatureValue(cat, vehicle.vehicleId);
			if (!picked) return null;
			return { label: picked.feature, value: picked.value };
		})
		.filter((r): r is { label: string; value: string } => r !== null)
		.slice(0, 4);

	return (
		<div
			className={cn('shrink-0 rounded-xl border border-subtle bg-surface overflow-hidden flex flex-col', className)}
			style={style}
		>
			{/* Badge */}
			{vehicle.badge && (
				<div className="px-3 pt-3">
					<Badge color="vehicle" variant="soft" size="md" pill>
						{vehicle.badge}
					</Badge>
				</div>
			)}

			{/* Image */}
			<div className="mx-3 mt-3 h-32 rounded-lg overflow-hidden bg-surface-subtle flex items-center justify-center">
				{vehicle.imageUrl ? (
					<img
						src={vehicle.imageUrl}
						alt={`${vehicle.modelYear} ${vehicle.make} ${vehicle.model}`}
						className="w-full h-full object-cover"
					/>
				) : (
					<span className="text-tertiary text-xs">{text.image}</span>
				)}
			</div>

			{/* Title */}
			<div className="px-3 pt-3">
				<p className="font-semibold text-sm text-primary leading-tight">
					{vehicle.modelYear} {vehicle.make} {vehicle.model}
				</p>
				<p className="text-xs text-secondary mt-0.5 truncate">{vehicle.versionName ?? vehicle.trimName}</p>
				<p className="text-sm font-medium text-primary mt-1">
					{getComparisonCurrency() === 'USD' ? text.msrp : text.price}{' '}
					{formatComparisonPrice(vehicle.msrp, locale, getComparisonCurrency())}
				</p>
			</div>

			{/* Divider */}
			{specRows.length > 0 && <hr className="mx-3 mt-3 border-subtle" />}

			{/* Spec rows */}
			{specRows.length > 0 && (
				<div className="px-3 pt-2 pb-1 space-y-2 flex-1">
					{specRows.map(({ label, value }) => (
						<div key={label}>
							<p className="text-xs font-semibold text-primary">{label}</p>
							<p className="text-xs text-secondary">{value}</p>
						</div>
					))}
				</div>
			)}

			{/* CTA */}
			<div className="px-3 pb-3 mt-3 flex justify-left">
				<Button size="sm" variant="solid" color="primary" onClick={handleViewInventory}>
					{text.inventory}
				</Button>
			</div>
		</div>
	);
}
