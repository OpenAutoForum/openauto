import { PLACEHOLDER_IMAGE } from '../../assets/placeholders.js';

function ContactDealerScreenFrame({
	isDesktop,
	safeAreaBottom,
	verticalAlign = 'start',
	children,
}: {
	isDesktop: boolean;
	safeAreaBottom: number;
	verticalAlign?: 'center' | 'start';
	children: React.ReactNode;
}) {
	return (
		<div
			className={
				isDesktop
					? verticalAlign === 'center'
						? 'flex flex-1 min-h-0 overflow-y-auto items-center justify-center px-12 py-12'
						: 'flex flex-1 min-h-0 overflow-y-auto justify-center px-12 pt-29 pb-12'
					: verticalAlign === 'center'
						? 'flex flex-1 min-h-0 overflow-y-auto flex-col items-center justify-center px-6'
						: 'flex flex-1 min-h-0 overflow-y-auto flex-col px-6 pt-22'
			}
			style={isDesktop ? undefined : { paddingBottom: `calc(32px + ${safeAreaBottom}px)` }}
		>
			<div className={isDesktop ? 'w-full max-w-135 text-center' : 'w-full text-center'}>{children}</div>
		</div>
	);
}

export function ContactDealerConfirmation({
	title,
	body,
	imageUrl,
	imageAlt,
	isDesktop,
	safeAreaBottom,
}: {
	title: string;
	body: string;
	imageUrl: string;
	imageAlt: string;
	isDesktop: boolean;
	safeAreaBottom: number;
}) {
	return (
		<ContactDealerScreenFrame isDesktop={isDesktop} safeAreaBottom={safeAreaBottom} verticalAlign="center">
			<div className="mx-auto flex h-13 w-13 items-center justify-center rounded-full border-4 border-current text-success">
				<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none">
					<path
						d="M5.5 12.5L10 17L18.5 7.5"
						stroke="currentColor"
						strokeWidth="2.8"
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				</svg>
			</div>
			<h1 className="mt-7 text-[22px] font-semibold leading-8 text-primary">{title}</h1>
			<p className="mx-auto mt-3 max-w-105 text-base leading-7 text-secondary">{body}</p>
			<img
				src={imageUrl || PLACEHOLDER_IMAGE}
				alt={imageAlt}
				className={
					isDesktop
						? 'mx-auto mt-9 h-auto max-h-67.5 w-102.5 object-contain'
						: 'mx-auto mt-16 h-auto max-h-60 w-80 object-contain'
				}
				onError={(e) => {
					e.currentTarget.src = PLACEHOLDER_IMAGE;
				}}
			/>
		</ContactDealerScreenFrame>
	);
}
