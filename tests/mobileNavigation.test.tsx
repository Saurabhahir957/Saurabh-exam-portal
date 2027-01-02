import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { Layout } from '@/components/Layout';

const mocks = vi.hoisted(() => ({
  user:{id:'local-admin',role:'admin',full_name:'Demo Admin',email:'demo@example.invalid'},
  logout:vi.fn(),listNotifications:vi.fn().mockResolvedValue([]),
}));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({user:mocks.user,logout:mocks.logout,mode:'supabase'})}));
vi.mock('@/context/PreferencesContext',()=>({usePreferences:()=>({theme:'light',toggleTheme:vi.fn(),language:'en',setLanguage:vi.fn(),t:(k:string)=>k,motion:true,toggleMotion:vi.fn()})}));
vi.mock('@/services/dataService',()=>({getDataService:()=>({listNotifications:mocks.listNotifications})}));

const renderLayout=()=>render(<MemoryRouter initialEntries={['/admin/dashboard']}><Layout><h1>Demo dashboard</h1></Layout></MemoryRouter>);
beforeEach(()=>{mocks.user.role='admin';});
afterEach(()=>{cleanup();document.documentElement.classList.remove('portal-drawer-open');});

describe('mobile navigation scrolling and admin ranking entry',()=>{
  it('opens an isolated scrollable menu, keeps it open on non-link clicks and unlocks on close',()=>{
    renderLayout();
    const open=screen.getByRole('button',{name:'Open navigation menu'});
    fireEvent.click(open);
    const nav=screen.getByLabelText('Workspace navigation');
    expect(nav).toHaveClass('open');
    expect(document.documentElement).toHaveClass('portal-drawer-open');
    fireEvent.click(nav);
    expect(nav).toHaveClass('open');
    fireEvent.keyDown(document,{key:'Escape'});
    expect(nav).not.toHaveClass('open');
    expect(document.documentElement).not.toHaveClass('portal-drawer-open');
    expect(open).toHaveFocus();
  });
  it('places admin leaderboard beside the dashboard and closes after navigating',()=>{
    renderLayout();
    fireEvent.click(screen.getByRole('button',{name:'Open navigation menu'}));
    const links=within(screen.getByLabelText('Workspace navigation')).getAllByRole('link');
    expect(links[0]).toHaveTextContent('Admin Dashboard');
    expect(links[1]).toHaveTextContent('Leaderboard & Ranking History');
    expect(links[1]).toHaveAttribute('href','/admin/leaderboard');
    fireEvent.click(links[1]);
    expect(document.documentElement).not.toHaveClass('portal-drawer-open');
  });
  it('uses the same scroll lock for students and dismisses from the background',()=>{
    mocks.user.role='student';
    renderLayout();
    fireEvent.click(screen.getByRole('button',{name:'Open navigation menu'}));
    expect(document.documentElement).toHaveClass('portal-drawer-open');
    fireEvent.click(screen.getByRole('button',{name:/^Close navigation$/}));
    expect(document.documentElement).not.toHaveClass('portal-drawer-open');
  });
  it('includes mobile drawer overflow rules and a sticky-header-compatible clipping rule',()=>{
    const css=readFileSync('src/styles/readability.css','utf8');
    expect(css).toContain('overflow-x:clip;overflow-y:visible');
    expect(css).toContain('height:calc(100dvh - var(--header-height))');
    expect(css).toContain('overflow-y:auto;overflow-x:hidden');
    expect(css).toContain('overscroll-behavior-y:contain;touch-action:pan-y');
    expect(css).toContain('html.portal-drawer-open body {overflow:hidden;overscroll-behavior:none}');
    expect(css).toContain('.sidebar>* {flex-shrink:0}');
  });
});
