import { FormattedMessage, useIntl } from 'react-intl';
import { EmptyState, SelectableCard, SelectedCheckmark, StepHeader } from '../../shared/components';
import { Badge } from '../../shared/components/ui';
import { getVehicleDisplayName } from '../../shared/utils';
import { HelpButton } from '../components/HelpPanel.js';
import type { Vehicle } from '../types.js';
import { formatBookingMetric } from '../utils.js';

interface VehicleStepProps {
	vehicles: Vehicle[];
	selectedVin: string | null;
	onSelect: (vin: string) => void;
	onHelp: () => void;
	isLoading?: boolean;
}

export function VehicleStep({ vehicles, selectedVin, onSelect, onHelp, isLoading }: VehicleStepProps) {
	const intl = useIntl();
	const t = (id: string) => intl.formatMessage({ id });
	if (isLoading && !vehicles.length) return null;
	if (!vehicles.length)
		return <EmptyState icon="🚗" title={t('booking.vehicle.empty.title')} message={t('booking.vehicle.empty.body')} />;
	return (
		<div className="space-y-4">
			<StepHeader
				title={t('booking.vehicle.title')}
				subtitle={t('booking.vehicle.subtitle')}
				trailing={<HelpButton onClick={onHelp} />}
			/>
			<div className="grid gap-3">
				{vehicles.map((vehicle) => {
					const selected = selectedVin === vehicle.vin;
					return (
						<SelectableCard
							key={vehicle.vin}
							id={vehicle.vin}
							isSelected={selected}
							onSelect={() => onSelect(vehicle.vin)}
							isDisabled={isLoading}
						>
							<div className="flex items-start justify-between gap-2">
								<div className="flex-1 min-w-0">
									<h4 className="font-semibold text-default">{getVehicleDisplayName(vehicle)}</h4>
									{vehicle.nickname && <p className="text-sm text-secondary">{vehicle.nickname}</p>}
								</div>
								<div className="flex items-center gap-2">
									{vehicle.primary && (
										<Badge color="success">
											<FormattedMessage id="booking.vehicle.primary" />
										</Badge>
									)}
									{selected && <SelectedCheckmark />}
								</div>
							</div>
							<div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-secondary">
								{vehicle.color && <span>{vehicle.color}</span>}
								<span>
									{vehicle.odometer === undefined
										? t('booking.vehicle.missingMileage')
										: formatBookingMetric(vehicle.odometer, intl.locale)}
								</span>
							</div>
							<p className="mt-2 text-xs text-tertiary font-mono">
								<FormattedMessage id="booking.vehicle.vin" values={{ vin: vehicle.vin.slice(-8) }} />
							</p>
						</SelectableCard>
					);
				})}
			</div>
		</div>
	);
}
