import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let installEvent: InstallEvent | null = null;
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installEvent = event as InstallEvent;
  window.dispatchEvent(new Event('sep-install-ready'));
});
const standalone = () => (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
export function InstallAppButton() {
  const [ready, setReady] = useState(Boolean(installEvent));
  const [instructions, setInstructions] = useState(false);
  const [installed, setInstalled] = useState(standalone);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onReady = () => setReady(Boolean(installEvent));
    const onInstall = () => { installEvent = null; setReady(false); setInstalled(true); };
    window.addEventListener('sep-install-ready', onReady);
    window.addEventListener('appinstalled', onInstall);
    onReady();
    return () => { window.removeEventListener('sep-install-ready', onReady); window.removeEventListener('appinstalled', onInstall); };
  }, []);
  if (installed) return null;
  async function install() {
    if (!ready || !installEvent) { setInstructions(v => !v); return; }
    const event = installEvent;
    installEvent = null;
    setReady(false);
    setBusy(true);
    setInstructions(false);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome !== 'accepted') setInstructions(true);
    } catch { setInstructions(true); }
    finally { setBusy(false); }
  }
  return <div className="install-app-wrap">
    <button type="button" className="btn btn-primary install-app-button" onClick={() => void install()} disabled={busy} aria-expanded={instructions}>
      <Download size={22} aria-hidden="true"/> {busy ? 'Opening install…' : 'Install Exam App'}
    </button>
    {instructions && <div role="status" className="install-instructions">
      <strong>Install on your device</strong>
      <p>Android or desktop: open Chrome or Edge, then select Install app or Add to Home Screen in the browser menu. iPhone/iPad: open this website in Safari, tap Share, then Add to Home Screen. If you are in an in-app browser, open the website in your main browser.</p>
      <p>Internet is required to take exams.</p>
    </div>}
  </div>;
}
