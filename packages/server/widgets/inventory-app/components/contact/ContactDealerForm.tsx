import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useIntl } from 'react-intl';
import { Button } from '../../../shared/components/ui/Button.js';
import { PLACEHOLDER_IMAGE } from '../../assets/placeholders.js';
import { contactCopy } from './contact-copy.js';
import { type ContactDealerFormValues, createContactDealerFormSchema } from './validation.js';

const FORM_CONTROL_CLASS =
	'w-full rounded-md border border-default bg-surface px-3 py-2 text-sm text-primary placeholder:text-tertiary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ring-primary,#3b82f6)]';

function FormField({
	label,
	error,
	errorId,
	children,
}: {
	label: string;
	error?: string;
	errorId?: string;
	children: React.ReactNode;
}) {
	return (
		<div>
			{/* biome-ignore lint/a11y/noLabelWithoutControl: children contains the input control */}
			<label className="block text-sm font-medium text-primary">
				{label}
				<div className="mt-1">{children}</div>
			</label>
			{error ? (
				<p id={errorId} className="mt-1 text-xs text-danger">
					{error}
				</p>
			) : null}
		</div>
	);
}

function RadioOption({
	label,
	value,
	checked,
	onChange,
}: {
	label: string;
	value: string;
	checked: boolean;
	onChange: (value: string) => void;
}) {
	return (
		<label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-primary">
			<input
				type="radio"
				name="preferredContactMethod"
				value={value}
				checked={checked}
				onChange={() => onChange(value)}
				className="h-4 w-4 accent-current"
			/>
			{label}
		</label>
	);
}

function getFieldError(
	errors: Record<string, { message?: string } | undefined>,
	field: string,
	isSubmitted: boolean,
	touchedFields: Record<string, boolean | undefined>,
): string | undefined {
	if (!isSubmitted && !touchedFields[field]) return undefined;
	return errors[field]?.message;
}

export type { ContactDealerFormValues };

export function ContactDealerForm({
	dealerName,
	dealerAddress,
	dealerPhone,
	vehicleTitle,
	vehicleSubtitle,
	imageUrl,
	isDesktop,
	marketLocale,
	onSubmit,
	defaultValues,
	submitError,
	safeAreaBottom = 0,
}: {
	dealerName: string;
	dealerAddress?: string;
	dealerPhone?: string;
	vehicleTitle: string;
	vehicleSubtitle?: string;
	imageUrl: string;
	isDesktop: boolean;
	marketLocale?: string;
	onSubmit: (values: ContactDealerFormValues) => void | Promise<void>;
	defaultValues: ContactDealerFormValues;
	submitError: string | null;
	safeAreaBottom?: number;
}) {
	const intl = useIntl();
	const copy = contactCopy(intl.locale);
	const market = marketLocale ?? intl.locale;
	const formId = useId();
	const {
		register,
		handleSubmit,
		control,
		watch,
		formState: { errors, isSubmitted, isSubmitting, touchedFields },
	} = useForm<ContactDealerFormValues>({
		resolver: zodResolver(createContactDealerFormSchema(intl.locale, market)),
		defaultValues,
	});

	const preferredMethod = watch('preferredContactMethod');
	const [localSubmitError, setLocalSubmitError] = useState<string | null>(null);
	const displayError = submitError ?? localSubmitError;

	async function onFormSubmit(values: ContactDealerFormValues) {
		setLocalSubmitError(null);
		try {
			await onSubmit(values);
		} catch (err) {
			setLocalSubmitError(
				err instanceof Error
					? err.message
					: intl.formatMessage({
							id: 'contact.dealer.submitError',
							defaultMessage: 'Could not submit. Please try again.',
						}),
			);
		}
	}

	const err = (field: keyof ContactDealerFormValues) =>
		getFieldError(
			errors as Record<string, { message?: string } | undefined>,
			field,
			isSubmitted,
			touchedFields as Record<string, boolean | undefined>,
		);

	const vehicleCard = (
		<div>
			<div className="flex h-24 w-full items-center justify-center rounded-[18px] bg-surface-secondary">
				<img
					src={imageUrl || PLACEHOLDER_IMAGE}
					alt={vehicleTitle}
					className="h-auto max-h-24 w-auto object-contain"
					onError={(e) => {
						e.currentTarget.src = PLACEHOLDER_IMAGE;
					}}
				/>
			</div>
			<div className="mt-3">
				<p className="text-sm font-normal leading-5 text-secondary">
					{intl.formatMessage({
						id: 'contact.dealer.vehicleOfInterest',
						defaultMessage: 'Vehicle of Interest',
					})}
				</p>
				<p className="mt-1 text-lg font-semibold leading-6.5 text-primary">{vehicleTitle}</p>
				{vehicleSubtitle ? <p className="text-sm font-normal leading-5.5 text-secondary">{vehicleSubtitle}</p> : null}
			</div>
		</div>
	);

	const dealerInfo = (
		<div className="mt-4 space-y-2.5">
			<p className="text-lg font-semibold leading-6.5 text-primary">
				{intl.formatMessage({
					id: 'dealer.contact.detailsTitle',
					defaultMessage: 'Dealer Details',
				})}
			</p>
			<p className="text-base font-semibold leading-6 text-primary">{dealerName}</p>
			{dealerAddress ? (
				<div className="flex items-start gap-3 text-base leading-6 text-primary">
					<span aria-hidden className="mt-px text-secondary">
						<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
							<path
								d="M10 17C13.5 13.1 15.25 10.15 15.25 7.75C15.25 4.85 12.9 2.5 10 2.5C7.1 2.5 4.75 4.85 4.75 7.75C4.75 10.15 6.5 13.1 10 17Z"
								stroke="currentColor"
								strokeWidth="1.8"
							/>
							<circle cx="10" cy="7.75" r="1.95" stroke="currentColor" strokeWidth="1.8" />
						</svg>
					</span>
					<span className="whitespace-pre-line wrap-break-word">{dealerAddress}</span>
				</div>
			) : null}
			{dealerPhone ? (
				<div className="flex items-start gap-3 text-base leading-6 text-primary">
					<span aria-hidden className="mt-px text-secondary">
						<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
							<path
								d="M4.84 3.92C5.28 3.48 6.02 3.45 6.5 3.88L8.21 5.42C8.71 5.86 8.8 6.59 8.45 7.14L7.34 8.84C8.08 10.27 9.24 11.43 10.67 12.17L12.37 11.06C12.92 10.71 13.65 10.8 14.09 11.3L15.63 13.01C16.06 13.49 16.03 14.23 15.59 14.67L14.94 15.32C14.3 15.96 13.37 16.25 12.48 16.08C10.43 15.7 8.23 14.38 6.39 12.54C4.55 10.7 3.23 8.5 2.85 6.45C2.68 5.56 2.97 4.63 3.61 3.99L4.84 3.92Z"
								stroke="currentColor"
								strokeWidth="1.8"
								strokeLinejoin="round"
							/>
						</svg>
					</span>
					<span>{dealerPhone}</span>
				</div>
			) : null}
		</div>
	);

	const formFields = (
		<>
			<div className="grid grid-cols-2 gap-3">
				<FormField
					label={intl.formatMessage({
						id: 'contact.dealer.field.firstName',
						defaultMessage: 'First name',
					})}
					error={err('firstName')}
					errorId={`${formId}-firstName-error`}
				>
					<input
						{...register('firstName')}
						aria-required
						aria-invalid={Boolean(err('firstName'))}
						aria-describedby={err('firstName') ? `${formId}-firstName-error` : undefined}
						type="text"
						autoComplete="given-name"
						className={FORM_CONTROL_CLASS}
					/>
				</FormField>
				<FormField
					label={intl.formatMessage({
						id: 'contact.dealer.field.lastName',
						defaultMessage: 'Last name',
					})}
					error={err('lastName')}
					errorId={`${formId}-lastName-error`}
				>
					<input
						{...register('lastName')}
						aria-required
						aria-invalid={Boolean(err('lastName'))}
						aria-describedby={err('lastName') ? `${formId}-lastName-error` : undefined}
						type="text"
						autoComplete="family-name"
						className={FORM_CONTROL_CLASS}
					/>
				</FormField>
			</div>

			<FormField
				label={intl.formatMessage({
					id: 'contact.dealer.field.zipCode',
					defaultMessage: 'Zip code',
				})}
				error={err('zipCode')}
				errorId={`${formId}-zipCode-error`}
			>
				<input
					{...register('zipCode')}
					aria-invalid={Boolean(err('zipCode'))}
					aria-describedby={err('zipCode') ? `${formId}-zipCode-error` : undefined}
					type="text"
					inputMode="numeric"
					maxLength={market === 'pt-BR' ? 9 : 5}
					placeholder={market === 'pt-BR' ? '00000-000' : '00000'}
					aria-required
					autoComplete="postal-code"
					className={FORM_CONTROL_CLASS}
				/>
			</FormField>

			<fieldset>
				<legend className="mb-2 text-sm font-medium text-primary">
					{intl.formatMessage({
						id: 'contact.dealer.preferredContactMethod',
						defaultMessage: 'Preferred contact method',
					})}
				</legend>
				<Controller
					name="preferredContactMethod"
					control={control}
					render={({ field }) => (
						<div className="flex gap-4">
							<RadioOption
								label={intl.formatMessage({
									id: 'contact.dealer.contactMethod.email',
									defaultMessage: 'Email',
								})}
								value="email"
								checked={field.value === 'email'}
								onChange={field.onChange}
							/>
							<RadioOption
								label={intl.formatMessage({
									id: 'contact.dealer.contactMethod.phone',
									defaultMessage: 'Phone',
								})}
								value="phone"
								checked={field.value === 'phone'}
								onChange={field.onChange}
							/>
						</div>
					)}
				/>
			</fieldset>

			<FormField
				label={`${intl.formatMessage({ id: 'contact.dealer.field.email', defaultMessage: 'Email address' })}${preferredMethod === 'phone' ? ` (${copy.optional})` : ''}`}
				error={err('emailAddress')}
				errorId={`${formId}-emailAddress-error`}
			>
				<input
					{...register('emailAddress')}
					aria-invalid={Boolean(err('emailAddress'))}
					aria-describedby={err('emailAddress') ? `${formId}-emailAddress-error` : undefined}
					type="email"
					aria-required={preferredMethod === 'email'}
					autoComplete="email"
					className={FORM_CONTROL_CLASS}
				/>
			</FormField>

			<FormField
				label={`${intl.formatMessage({ id: 'contact.dealer.field.phoneNumber', defaultMessage: 'Phone number' })}${preferredMethod === 'email' ? ` (${copy.optional})` : ''}`}
				error={err('phoneNumber')}
				errorId={`${formId}-phoneNumber-error`}
			>
				<input
					{...register('phoneNumber')}
					aria-invalid={Boolean(err('phoneNumber'))}
					aria-describedby={err('phoneNumber') ? `${formId}-phoneNumber-error` : undefined}
					type="tel"
					aria-required={preferredMethod === 'phone'}
					autoComplete="tel"
					className={FORM_CONTROL_CLASS}
				/>
			</FormField>

			<FormField
				label={intl.formatMessage({
					id: 'contact.dealer.field.message',
					defaultMessage: 'Message (optional)',
				})}
				error={err('message')}
				errorId={`${formId}-message-error`}
			>
				<textarea
					{...register('message')}
					aria-invalid={Boolean(err('message'))}
					aria-describedby={err('message') ? `${formId}-message-error` : undefined}
					rows={3}
					className={`${FORM_CONTROL_CLASS} resize-none`}
				/>
			</FormField>

			{/* Consent */}
			<div>
				<label className="flex cursor-pointer items-start gap-2 text-xs text-secondary">
					<input
						{...register('consent')}
						aria-invalid={Boolean(err('consent'))}
						aria-describedby={err('consent') ? `${formId}-consent-error` : undefined}
						aria-required
						type="checkbox"
						className="mt-0.5 h-4 w-4 shrink-0"
					/>
					<span>{copy.acknowledgement}</span>
				</label>
				{err('consent') ? (
					<p id={`${formId}-consent-error`} className="mt-1 text-xs text-danger">
						{err('consent')}
					</p>
				) : null}
			</div>
		</>
	);

	if (isDesktop) {
		return (
			<form
				noValidate
				onSubmit={handleSubmit(onFormSubmit)}
				className="flex min-h-0 flex-1 justify-center overflow-hidden px-11 pt-10.5"
			>
				<div className="grid h-full w-full max-w-4xl min-h-0 grid-cols-2 gap-21">
					{/* Left sidebar */}
					<div className="sticky top-0 self-start space-y-4">
						<h2 className="text-2xl font-semibold leading-8 text-primary">{copy.heading}</h2>
						<p className="text-base font-normal leading-6 text-secondary">{copy.intro}</p>
						{vehicleCard}
						{dealerInfo}
					</div>

					{/* Right form column */}
					<div
						className="-ml-2 min-w-0 space-y-4 overflow-y-auto px-2"
						style={{
							paddingBottom: safeAreaBottom > 0 ? `${safeAreaBottom + 24}px` : '24px',
						}}
					>
						<h3 className="text-xl font-semibold leading-7 text-primary">
							{intl.formatMessage({
								id: 'contact.dealer.contactInformation',
								defaultMessage: 'Your Contact Information',
							})}
						</h3>
						{displayError ? (
							<div role="alert" className="alert-danger-soft rounded-md p-3 text-sm">
								{displayError}
							</div>
						) : null}
						{formFields}
						<Button
							type="submit"
							block
							className="min-h-11 px-4 text-base font-medium leading-5"
							disabled={isSubmitting}
						>
							{isSubmitting ? copy.submitting : copy.submit}
						</Button>
					</div>
				</div>
			</form>
		);
	}

	// Mobile layout
	return (
		<form
			noValidate
			onSubmit={handleSubmit(onFormSubmit)}
			className="min-h-0 flex-1 overflow-y-auto px-6 pt-2"
			style={{
				paddingBottom: safeAreaBottom > 0 ? `${safeAreaBottom + 24}px` : '24px',
			}}
		>
			<h2 className="mt-5 text-lg font-semibold text-primary">{copy.heading}</h2>
			<p className="mt-4.5 max-w-80 text-sm text-secondary">{copy.intro}</p>

			<div className="mt-7">{vehicleCard}</div>

			{displayError ? (
				<div role="alert" className="alert-danger-soft mt-5 rounded-md p-3 text-sm">
					{displayError}
				</div>
			) : null}

			<div className="mt-6.5 space-y-4">{formFields}</div>

			<div className="mt-6.5">{dealerInfo}</div>

			<Button
				type="submit"
				block
				className="mt-7 min-h-11 px-4 text-base font-medium leading-5"
				disabled={isSubmitting}
			>
				{isSubmitting ? copy.submitting : copy.submit}
			</Button>
		</form>
	);
}
