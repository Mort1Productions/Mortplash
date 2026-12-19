import {useEffect,useState} from 'react';
import {Monitor} from 'lucide-react';
import {getDisplayMode,setDisplayMode,type DisplayMode} from './browser-compat';
export function DisplayOptions(){
 const [value,setValue]=useState(getDisplayMode);
 useEffect(()=>{const update=()=>setValue(getDisplayMode());window.addEventListener('mortplash-display-mode',update);window.addEventListener('storage',update);return()=>{window.removeEventListener('mortplash-display-mode',update);window.removeEventListener('storage',update);};},[]);
 return <label className="display-mode-option"><Monitor size={17}/><span>Display mode</span><select aria-label="Display mode" value={value} onChange={e=>setDisplayMode(e.target.value as DisplayMode)}><option value="auto">Automatic</option><option value="standard">Standard</option><option value="tv">Smart TV</option></select></label>;
}
