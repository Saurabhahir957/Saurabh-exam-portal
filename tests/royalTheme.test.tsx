import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PreferencesProvider, usePreferences } from '@/context/PreferencesContext';
import { LoadingPanel } from '@/components/LoadingPanel';

function PreferencesProbe() {
  const { motion, toggleMotion, theme, toggleTheme } = usePreferences();
  return <><button onClick={toggleMotion}>{motion ? 'Motion on' : 'Motion off'}</button><button onClick={toggleTheme}>{theme}</button></>;
}

describe('royal theme accessibility', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { cleanup(); document.documentElement.removeAttribute('data-motion');document.documentElement.removeAttribute('data-theme'); });
  it('persists the motion setting independently of the color theme', () => {
    const { unmount } = render(<PreferencesProvider><PreferencesProbe/></PreferencesProvider>);
    expect(document.documentElement.dataset.motion).toBe('on');
    fireEvent.click(screen.getByRole('button', { name: 'Motion on' }));
    expect(localStorage.getItem('sep_motion')).toBe('off');
    fireEvent.click(screen.getByRole('button', { name: 'light' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.motion).toBe('off');
    unmount();
    render(<PreferencesProvider><PreferencesProbe/></PreferencesProvider>);
    expect(screen.getByRole('button', { name: 'Motion off' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'dark' })).toBeInTheDocument();
  });
  it('migrates the legacy violet theme to white while retaining motion preferences', () => {
    localStorage.setItem('sep_theme', 'dark');
    localStorage.setItem('sep_motion', 'off');
    render(<PreferencesProvider><PreferencesProbe/></PreferencesProvider>);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.motion).toBe('off');
    expect(localStorage.getItem('sep_palette')).toBe('white-blue');
  });
  it('exposes a readable loading status and hides decorative skeletons from assistive tech', () => {
    const { container } = render(<LoadingPanel label="Loading results…"/>);
    expect(screen.getByRole('status')).toHaveTextContent('Loading results…');
    expect(container.querySelector('.skeleton-layout')).toHaveAttribute('aria-hidden', 'true');
  });
});
