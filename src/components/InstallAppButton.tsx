import { useEffect,useState } from 'react';
type InstallEvent=Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
let installEvent:InstallEvent|null=null;
if(typeof window!=='undefined')window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event as InstallEvent;window.dispatchEvent(new Event('sep-install-ready'));});
export function InstallAppButton(){
  const [ready,setReady]=useState(Boolean(installEvent));const [instructions,setInstructions]=useState(false);
  const [installed,setInstalled]=useState(false);
  useEffect(()=>{
    const onReady=()=>setReady(Boolean(installEvent));
    const onInstall=()=>{installEvent=null;setReady(false);setInstalled(true);};
    window.addEventListener('sep-install-ready',onReady);window.addEventListener('appinstalled',onInstall);
    return()=>{window.removeEventListener('sep-install-ready',onReady);window.removeEventListener('appinstalled',onInstall);};
  },[]);
  if(installed||(typeof window.matchMedia==='function'&&window.matchMedia('(display-mode: standalone)').matches))return null;
  return <div><button type="button" className="btn btn-secondary" onClick={async()=>{
    if(ready&&installEvent){const e=installEvent;installEvent=null;setReady(false);try{await e.prompt();await e.userChoice;}catch{setInstructions(true);}}
    else setInstructions(v=>!v);
  }}>Install exam app</button>
    {instructions&&<p className="muted-copy">Open the browser menu and choose Install app or Add to Home Screen, if supported. Internet is required for tests.</p>}
  </div>;
}
