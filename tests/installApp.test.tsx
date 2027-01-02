import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InstallAppButton } from '@/components/InstallAppButton';
afterEach(cleanup);

describe('PWA installation control',()=>{
  it('shows clear browser installation instructions when native install is unavailable',()=>{
    render(<InstallAppButton/>);
    fireEvent.click(screen.getByRole('button',{name:'Install Exam App'}));
    expect(screen.getByText(/Android: open this site in Chrome/)).toBeInTheDocument();
    expect(screen.getByText(/iPhone\/iPad: open in Safari/)).toBeInTheDocument();
  });
  it('invokes the browser native install prompt and reports actual installation event',async()=>{
    const prompt=vi.fn().mockResolvedValue(undefined);
    const event=Object.assign(new Event('beforeinstallprompt',{cancelable:true}),{prompt,userChoice:Promise.resolve({outcome:'accepted'})});
    window.dispatchEvent(event);
    render(<InstallAppButton/>);
    fireEvent.click(screen.getByRole('button',{name:'Install Exam App'}));
    await waitFor(()=>expect(prompt).toHaveBeenCalledTimes(1));
    fireEvent(window,new Event('appinstalled'));
    await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('Exam app installed'));
  });
});
