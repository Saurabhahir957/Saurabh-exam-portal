import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { InstallAppButton } from '@/components/InstallAppButton';
afterEach(() => {cleanup(); window.dispatchEvent(new Event('appinstalled'));});
describe('Install Exam App', () => {
  it('shows instructions when a browser has no native install event', () => {
    render(<InstallAppButton/>);
    fireEvent.click(screen.getByRole('button',{name:'Install Exam App'}));
    expect(screen.getByText('Install on your device')).toBeInTheDocument();
  });
  it('invokes the real browser prompt when available', () => {
    const prompt=vi.fn(async()=>{});
    const event=Object.assign(new Event('beforeinstallprompt',{cancelable:true}),{prompt,userChoice:Promise.resolve({outcome:'accepted'})});
    window.dispatchEvent(event);
    render(<InstallAppButton/>);
    fireEvent.click(screen.getByRole('button',{name:'Install Exam App'}));
    expect(prompt).toHaveBeenCalledOnce();
  });
});
