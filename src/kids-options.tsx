import {Smile} from 'lucide-react';
export const KIDS_THEMES=['t4','t6','t13'] as const;
export function KidsOption({enabled,onChange,disabled=false}:{enabled:boolean;onChange:(enabled:boolean)=>void;disabled?:boolean}){
 return <label className="kids-option"><Smile size={20} aria-hidden="true"/><span><strong>Kids mode</strong>{enabled&&<small>Child-friendly questions. Adult supervision recommended.</small>}</span><input type="checkbox" role="switch" aria-label="Kids mode" checked={enabled} disabled={disabled} onChange={e=>onChange(e.target.checked)}/></label>;
}
