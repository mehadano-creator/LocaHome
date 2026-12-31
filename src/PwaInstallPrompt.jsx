import { useEffect, useState } from 'react'

export default function PwaInstallPrompt() {
  const [prompt,setPrompt]=useState(null)
  const [visible,setVisible]=useState(false)
  useEffect(()=>{
    const registerServiceWorker=()=>navigator.serviceWorker.register('/sw.js').catch(error=>console.warn('LocaHome service worker registration failed:',error))
    if('serviceWorker' in navigator){
      if(document.readyState==='complete') registerServiceWorker()
      else window.addEventListener('load',registerServiceWorker,{once:true})
    }
    const installed=window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone
    if(installed)return()=>window.removeEventListener('load',registerServiceWorker)
    const onPrompt=e=>{e.preventDefault();setPrompt(e);setVisible(true)}
    window.addEventListener('beforeinstallprompt',onPrompt)
    const onInstalled=()=>{setVisible(false);setPrompt(null)}
    window.addEventListener('appinstalled',onInstalled)
    return()=>{
      window.removeEventListener('load',registerServiceWorker)
      window.removeEventListener('beforeinstallprompt',onPrompt)
      window.removeEventListener('appinstalled',onInstalled)
    }
  },[])
  async function install(){if(!prompt)return;await prompt.prompt();await prompt.userChoice;setPrompt(null);setVisible(false)}
  if(!visible||!prompt)return null
  return <aside className="lh-install-banner"><div><b>Installez LocaHome</b><span>Accédez plus rapidement à vos logements depuis votre téléphone.</span></div><button onClick={install}>Installer</button><button className="lh-install-close" aria-label="Fermer" onClick={()=>setVisible(false)}>×</button></aside>
}
