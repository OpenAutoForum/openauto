import { useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Button, Textarea } from '../../shared/components/ui';
import { useMCPAppContext } from '../../shared/hooks/use-mcp-app.js';
import { type HelpContext, STEP_CONFIG, type WizardStepId } from '../types.js';
import { buildHelpPrompt } from '../utils.js';

interface HelpPanelProps {
	isOpen: boolean;
	onClose: () => void;
	currentStep: WizardStepId;
	context: HelpContext;
}

export function HelpPanel({ isOpen, onClose, currentStep, context }: HelpPanelProps) {
	const intl = useIntl();
	const t = (id: string) => intl.formatMessage({ id });
	const mcp = useMCPAppContext();
	const [question, setQuestion] = useState('');
	const [submitting, setSubmitting] = useState(false);
	const [failed, setFailed] = useState(false);
	const submit = async () => {
		if (!question.trim() || submitting) return;
		setSubmitting(true);
		setFailed(false);
		try {
			if (!mcp?.app) throw new Error('MCP context unavailable');
			await mcp.app.sendMessage({
				role: 'user',
				content: [
					{
						type: 'text',
						text: buildHelpPrompt(intl, question.trim(), context),
					},
				],
			});
			setQuestion('');
			onClose();
		} catch {
			setFailed(true);
		} finally {
			setSubmitting(false);
		}
	};
	const examples = Array.from(
		{
			length: currentStep === 'services' || currentStep === 'transport' ? 3 : 2,
		},
		(_, index) => t(`booking.help.${currentStep}.${index + 1}`),
	);
	if (!isOpen) return null;
	return (
		<>
			<button
				type="button"
				className="fixed inset-0 bg-black/20 z-40 cursor-default"
				onClick={onClose}
				aria-label={t('booking.help.close')}
			/>
			<div
				role="dialog"
				aria-modal="true"
				aria-label={t('booking.help.title')}
				onKeyDown={(e) => e.key === 'Escape' && onClose()}
				className="fixed top-0 right-0 h-full w-80 max-w-[90vw] bg-surface shadow-lg z-50 overflow-y-auto"
			>
				<div className="p-4 border-b border-default">
					<div className="flex justify-between items-center">
						<h3 className="text-lg font-semibold">
							<FormattedMessage id="booking.help.title" />
						</h3>
						<Button variant="ghost" color="secondary" size="sm" onClick={onClose} aria-label={t('booking.help.close')}>
							×
						</Button>
					</div>
					<p className="text-sm text-secondary mt-1">
						<FormattedMessage id="booking.help.step" values={{ step: t(STEP_CONFIG[currentStep].label) }} />
					</p>
				</div>
				<div className="p-4 flex flex-col">
					<p className="text-sm text-secondary mb-4">
						<FormattedMessage id="booking.help.body" />
					</p>
					<Textarea
						value={question}
						onChange={(e) => setQuestion(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === 'Enter' && !e.shiftKey) {
								e.preventDefault();
								void submit();
							}
						}}
						placeholder={t('booking.help.placeholder')}
						aria-label={t('booking.help.placeholder')}
						rows={3}
						disabled={submitting}
					/>
					{failed && (
						<p role="alert" className="text-danger text-sm mt-2">
							<FormattedMessage id="booking.help.error" />
						</p>
					)}
					<Button className="mt-3 w-full" color="primary" onClick={submit} disabled={!question.trim() || submitting}>
						<FormattedMessage id={submitting ? 'booking.help.sending' : 'booking.help.ask'} />
					</Button>
					<div className="mt-6">
						<p className="text-xs text-tertiary mb-2 uppercase tracking-wide">
							<FormattedMessage id="booking.help.examples" />
						</p>
						<div className="space-y-2">
							{examples.map((example) => (
								<button
									key={example}
									type="button"
									disabled={submitting}
									onClick={() => setQuestion(example)}
									className="w-full text-left text-sm p-2 rounded bg-surface-secondary hover:bg-surface-tertiary text-secondary"
								>
									{example}
								</button>
							))}
						</div>
					</div>
				</div>
			</div>
		</>
	);
}

export function HelpButton({ onClick }: { onClick: () => void }) {
	return (
		<Button variant="ghost" color="secondary" size="sm" onClick={onClick}>
			<FormattedMessage id="booking.help.button" />
		</Button>
	);
}
