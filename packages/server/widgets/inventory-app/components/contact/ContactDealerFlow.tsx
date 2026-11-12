import { useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { PLACEHOLDER_IMAGE } from '../../assets/placeholders.js';
import type { InventoryListingDetail, InventoryVehicleSummary } from '../../types/inventory.js';
import { joinNonEmpty } from '../../utils/helpers.js';
import { ContactDealerConfirmation } from './ContactDealerConfirmation.js';
import { ContactDealerForm, type ContactDealerFormValues } from './ContactDealerForm.js';
import { contactCopy } from './contact-copy.js';
import { DEFAULT_CONTACT_DEALER_FORM_VALUES } from './validation.js';

type ContactFlowData = {
	dealerName: string;
	dealerAddress?: string;
	dealerPhone?: string;
	imageUrl: string;
	vehicleTitle: string;
	vehicleSubtitle?: string;
};

function buildContactFlowData(
	detail: InventoryListingDetail | null,
	summary: InventoryVehicleSummary | null,
	fallbackBrand: string,
): ContactFlowData | null {
	if (!detail && !summary) return null;

	const modelYear = detail?.modelYear ?? summary?.modelYear;
	const make = detail?.make ?? summary?.make ?? fallbackBrand;
	const model = detail?.model ?? summary?.model;
	const vehicleTitle =
		joinNonEmpty([modelYear != null ? String(modelYear) : undefined, make, model], ' ') ?? fallbackBrand;

	return {
		dealerName: detail?.dealerName ?? summary?.dealerName ?? fallbackBrand,
		dealerAddress: detail?.dealerAddress,
		dealerPhone: detail?.dealerPhone,
		imageUrl: detail?.heroImageUrl ?? summary?.imageUrl ?? PLACEHOLDER_IMAGE,
		vehicleTitle,
		vehicleSubtitle: joinNonEmpty([detail?.trim ?? summary?.trim, detail?.subtitle ?? summary?.subtitle], ' '),
	};
}

function getContactFormResetKey(
	selectedVehicle: InventoryListingDetail | null,
	selectedVehicleSummary: InventoryVehicleSummary | null,
) {
	return selectedVehicle?.vehicleKey ?? selectedVehicleSummary?.vehicleKey ?? '';
}

export function ContactDealerFlow({
	selectedVehicle,
	selectedVehicleSummary,
	fallbackBrand,
	isDesktop,
	marketLocale,
	mode,
	onSubmit,
	onBack,
	safeAreaBottom = 0,
}: {
	selectedVehicle: InventoryListingDetail | null;
	selectedVehicleSummary: InventoryVehicleSummary | null;
	fallbackBrand: string;
	isDesktop: boolean;
	marketLocale?: string;
	mode: 'form' | 'success';
	onSubmit: (values: ContactDealerFormValues) => void | Promise<void>;
	onBack?: () => void;
	safeAreaBottom?: number;
}) {
	const intl = useIntl();
	const copy = contactCopy(intl.locale);
	const backRef = useRef<HTMLButtonElement>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: restore keyboard focus on each contact route transition
	useEffect(() => {
		backRef.current?.focus({ preventScroll: true });
	}, [mode]);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const flowData = buildContactFlowData(selectedVehicle, selectedVehicleSummary, fallbackBrand);

	const resetKey = getContactFormResetKey(selectedVehicle, selectedVehicleSummary);

	// biome-ignore lint/correctness/useExhaustiveDependencies: clear error when resetKey changes
	useEffect(() => {
		setSubmitError(null);
	}, [resetKey]);

	if (!flowData) return null;

	async function handleSubmit(values: ContactDealerFormValues) {
		setSubmitError(null);
		try {
			await onSubmit(values);
		} catch (error) {
			const message =
				error instanceof Error
					? error.message
					: intl.formatMessage({
							id: 'contact.dealer.submitError',
							defaultMessage: 'The dealer inquiry could not be submitted.',
						});
			setSubmitError(message);
			throw error;
		}
	}

	return (
		<section className="flex h-full min-h-0 flex-col bg-surface text-primary">
			{onBack && (
				<button
					type="button"
					ref={backRef}
					onClick={onBack}
					className="mx-6 mt-2 min-h-11 self-start rounded-md px-3 text-sm underline focus-visible:outline-2"
				>
					{mode === 'form' ? copy.backVehicle : copy.backInventory}
				</button>
			)}
			<p className="px-6 pt-3 text-sm text-secondary" role="note">
				{intl.formatMessage({
					id: 'contact.dealer.simulationNotice',
					defaultMessage: 'Demo only. This form does not send an inquiry to the dealer.',
				})}
			</p>
			{mode === 'form' ? (
				<ContactDealerForm
					key={resetKey}
					dealerName={flowData.dealerName}
					dealerAddress={flowData.dealerAddress}
					dealerPhone={flowData.dealerPhone}
					vehicleTitle={flowData.vehicleTitle}
					vehicleSubtitle={flowData.vehicleSubtitle}
					imageUrl={flowData.imageUrl}
					isDesktop={isDesktop}
					marketLocale={marketLocale}
					onSubmit={handleSubmit}
					defaultValues={DEFAULT_CONTACT_DEALER_FORM_VALUES}
					submitError={submitError}
					safeAreaBottom={safeAreaBottom}
				/>
			) : (
				<ContactDealerConfirmation
					title={intl.formatMessage({
						id: 'contact.dealer.confirmation.title',
						defaultMessage: 'Demo inquiry completed',
					})}
					body={intl.formatMessage(
						{
							id: 'contact.dealer.confirmation.body',
							defaultMessage: 'This was a simulation. No inquiry was sent to {dealerName}.',
						},
						{ dealerName: flowData.dealerName },
					)}
					imageUrl={flowData.imageUrl}
					imageAlt={flowData.vehicleTitle}
					isDesktop={isDesktop}
					safeAreaBottom={safeAreaBottom}
				/>
			)}
		</section>
	);
}
