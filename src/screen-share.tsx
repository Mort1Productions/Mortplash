import {createPortal} from 'react-dom';
import { useState } from 'react';
import { Check, Copy, ExternalLink, Monitor, Share2, X } from 'lucide-react';
import { translateError, useLocale } from './locale';
import { gameApi } from './game-api';

export function ScreenShare({ code }: { code: string }) {
  const {t,language}=useLocale();
  const [opened,setOpened]=useState(false),[url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
  async function open() {
    setOpened(!opened); if(opened || url || busy) return;
    setBusy(true); setError('');
    try {
      const data=await gameApi<{screenToken:string}>('screen_link',{},code);
      if(!/^[a-f0-9]{64}$/.test(data.screenToken)) throw new Error('Could not create the TV link. Try again.');
      setUrl(`${location.origin}/screen?room=${code}#${data.screenToken}`);
    } catch(e) {setError(translateError(e instanceof Error ? e.message : 'Could not create the TV link.',language));}
    finally {setBusy(false);}
  }
  async function copy() { try { await navigator.clipboard.writeText(url); setCopied(true); } catch {setError(t('Kopier TV-lenken fra feltet nedenfor.','Copy the TV link from the field below.'));} }
  async function share() {try {await navigator.share({title:'Mortplash',text:t('Åpne TV-visningen.','Open the TV view.'),url});} catch(e) {if(!(e instanceof Error && e.name==='AbortError')) await copy();}}
  return <div className="screen-share"><button type="button" className="screen-share-toggle" onClick={open} aria-expanded={opened}><Monitor size={17}/> {t("TV","TV")}</button>{opened && createPortal(<section className="screen-share-panel" aria-label={t("Del på TV","Share on a TV")}><button className="screen-share-close" onClick={()=>setOpened(false)} aria-label={t("Lukk TV-valg","Close TV options")}><X size={18}/></button><h2>{t("TV-visning","TV view")}</h2><p>{t("Åpne TV-lenken på skjermen du vil bruke.","Open the TV link on the display you want to use.")}</p>{busy && <p role="status">{t("Lager TV-lenke …","Preparing TV link …")}</p>}{error && <p className="notice" role="alert">{error}</p>}{url && <><a className="button secondary" href={url} target="_blank" rel="noopener noreferrer">{t("Åpne TV-visning","Open TV view")} <ExternalLink size={18}/></a><div className="tv-link-actions"><button type="button" onClick={copy}>{copied ? <Check size={16}/> : <Copy size={16}/>} {copied ? t('Kopiert','Copied!') : t('Kopier TV-lenke','Copy TV link')}</button>{typeof navigator.share==='function' && <button type="button" onClick={share}><Share2 size={16}/>{t("Del lenke","Share link")}</button>}</div><input className="tv-link-input" aria-label={t("TV-lenke","TV link")} value={url} readOnly onFocus={e=>e.target.select()}/></>}</section>,document.body)}</div>;
}
