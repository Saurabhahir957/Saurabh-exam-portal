import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkGoogleProvider, detectGoogleFlow, portalRoot } from '@/services/googleOAuth';

const SITE = 'https://saurabh-exam-portal.pages.dev/';
const now = 100000000;
const fresh = {getItem: () => String(now - 1000)};
const empty = { getItem: () => null };
const expired = {getItem: () => String(now - 16 * 60 * 1000)};

describe('Google sign-in', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('uses the existing portal origin without leaking query or hash into the callback', () => {
    expect(portalRoot(SITE + '?sep_google=start#/login')).toBe(SITE);
    expect(portalRoot('https://example.github.io/repo/#/register')).toBe('https://example.github.io/repo/');
  });
  it('recognizes a fresh Google start, PKCE callback and cancellation', () => {
    expect(detectGoogleFlow(SITE+'?sep_google=start',fresh,now)).toBe('start');
    expect(detectGoogleFlow(SITE+'?code=example',fresh,now)).toBe('callback');
    expect(detectGoogleFlow(SITE+'#error=access_denied',fresh,now)).toBe('failed');
  });
  it('does not consume existing password/confirmation links or stale OAuth intents', () => {
    expect(detectGoogleFlow(SITE+'#/login',fresh,now)).toBeNull();
    expect(detectGoogleFlow(SITE+'#access_token=test&type=signup',fresh,now)).toBeNull();
    expect(detectGoogleFlow(SITE+'?code=example',empty,now)).toBeNull();
    expect(detectGoogleFlow(SITE+'?code=example',expired,now)).toBeNull();
  });
  it('reports a disabled Google provider without navigating or creating accounts', async () => {
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({external:{google:false}})}));
    await expect(checkGoogleProvider()).rejects.toThrow('Google sign-in is not enabled yet');
  });
  it('passes an enabled provider without changing email/password settings', async () => {
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({external:{google:true}})}));
    await expect(checkGoogleProvider()).resolves.toBeUndefined();
  });
  it('falls back to the SDK authorizer when the settings endpoint cannot be read', async () => {
    vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('Network error')));
    await expect(checkGoogleProvider()).resolves.toBeUndefined();
  });
});
