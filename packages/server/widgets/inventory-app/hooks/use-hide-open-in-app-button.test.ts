import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMCPApp } from '../../shared/hooks/use-mcp-app.js';
import { useHideOpenInAppButton } from './use-hide-open-in-app-button.js';

vi.mock('react', () => ({ useEffect: vi.fn() }));
vi.mock('../../shared/hooks/use-mcp-app.js', () => ({ useMCPApp: vi.fn() }));

describe('ChatGPT inventory header action', () => {
	let hostWindow: EventTarget & { openai?: Window['openai'] };
	let cleanup: (() => void) | undefined;
	const setOpenInAppUrl = vi.fn();

	beforeEach(() => {
		hostWindow = new EventTarget();
		hostWindow.openai = { setOpenInAppUrl };
		vi.stubGlobal('window', hostWindow);
		vi.mocked(useMCPApp).mockReturnValue({
			isConnected: true,
		} as ReturnType<typeof useMCPApp>);
		vi.mocked(useEffect).mockImplementation((effect) => {
			cleanup?.();
			cleanup = effect() || undefined;
		});
	});

	afterEach(() => {
		cleanup?.();
		cleanup = undefined;
		vi.unstubAllGlobals();
		vi.clearAllMocks();
	});

	it('hides the native button without replacing the listing destination', () => {
		useHideOpenInAppButton();
		expect(setOpenInAppUrl).toHaveBeenCalledExactlyOnceWith({ href: null });
	});

	it('waits for the MCP connection and retries when it connects', () => {
		vi.mocked(useMCPApp).mockReturnValue({
			isConnected: false,
		} as ReturnType<typeof useMCPApp>);
		useHideOpenInAppButton();
		expect(setOpenInAppUrl).not.toHaveBeenCalled();

		vi.mocked(useMCPApp).mockReturnValue({
			isConnected: true,
		} as ReturnType<typeof useMCPApp>);
		useHideOpenInAppButton();
		expect(setOpenInAppUrl).toHaveBeenLastCalledWith({
			href: null,
		});
	});

	it('handles a late ChatGPT bridge and removes the listener on cleanup', () => {
		delete hostWindow.openai;
		useHideOpenInAppButton();
		expect(setOpenInAppUrl).not.toHaveBeenCalled();

		hostWindow.openai = { setOpenInAppUrl };
		hostWindow.dispatchEvent(new Event('openai:set_globals'));
		expect(setOpenInAppUrl).toHaveBeenCalledExactlyOnceWith({
			href: null,
		});
		hostWindow.dispatchEvent(new Event('openai:set_globals'));
		expect(setOpenInAppUrl).toHaveBeenCalledTimes(1);

		cleanup?.();
		hostWindow.openai = { setOpenInAppUrl: vi.fn() };
		hostWindow.dispatchEvent(new Event('openai:set_globals'));
		expect(hostWindow.openai.setOpenInAppUrl).not.toHaveBeenCalled();
	});

	it('does nothing on hosts without the ChatGPT extension', () => {
		delete hostWindow.openai;
		expect(() => useHideOpenInAppButton()).not.toThrow();
	});

	it('keeps the header action hidden when the same bridge enters fullscreen', () => {
		hostWindow.openai = { setOpenInAppUrl, displayMode: 'inline' };
		useHideOpenInAppButton();
		hostWindow.openai.displayMode = 'fullscreen';
		hostWindow.dispatchEvent(new Event('openai:set_globals'));
		expect(setOpenInAppUrl).toHaveBeenCalledTimes(2);
		expect(setOpenInAppUrl).toHaveBeenLastCalledWith({
			href: null,
		});
		hostWindow.dispatchEvent(new Event('openai:set_globals'));
		expect(setOpenInAppUrl).toHaveBeenCalledTimes(2);
	});
});
