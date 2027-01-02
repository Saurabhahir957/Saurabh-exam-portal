import { useEffect, useState } from 'react';
import { Download, CheckCircle2 } from 'lucide-react';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let installEvent: InstallEvent | null = null;
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installEvent = event as InstallEvent;
  window.dispatchEvent(new Event('sep-install-ready'));
});
const isStandalone = () => typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export function InstallAppButton() {
  const [ready, setReady] = useState(Boolean(installEvent));
  const [instructions, setInstructions] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    const onReady = () => setReady(Boolean(installEvent));
    const onInstall = () => { installEvent = null; setReady(false); setInstalled(true); setInstructions(false); };
    window.addEventListener('sep-install-ready', onReady);
    window.addEventListener('appinstalled', onInstall);
    onReady();
    return () => { window.removeEventListener('sep-install-ready', onReady); window.removeEventListener('appinstalled', onInstall); };
  }, []);
  if (isStandalone()) return null;
  if (installed) return <span className="app-install-status" role="status"><CheckCircle2 size={18}/> Exam app installed</span>;
  return <div className="app-install">
    <button type="button" className="btn btn-primary install-app-button" aria-expanded={instructions} disabled={working} onClick={async () => {
      if (!ready || !installEvent) { setInstructions(v => !v); return; }
      const event = installEvent;
      installEvent = null; setReady(false); setWorking(true);
      try {
        await event.prompt();
        const choice = await event.userChoice;
        setInstructions(choice.outcome !== 'accepted');
      } catch { setInstructions(true); }
      finally { setWorking(false); }
    }}><Download size={19} aria-hidden="true"/> {working ? 'Opening install prompt…' : 'Install Exam App'}</button>
    {instructions && <div className="app-install-instructions" role="status">
      <strong>Install from your browser</strong>
      <p>Android: open this site in Chrome, tap the three-dot menu, then Install app or Add to Home screen.</p>
      <p>iPhone/iPad: open in Safari, tap Share, then Add to Home Screen.</p>
      <p>Computer: use your browser’s install icon or menu, if available.</p>
      <small>Internet is required for exams. If an install option is missing, open the site directly in your browser.</small>
    </div>}
  </div>;
}
