import {UsersRound} from 'lucide-react';
export const KIDS_THEMES=['t4','t6','t13'] as const;
export function KidsOption({enabled,onChange,disabled=false}:{enabled:boolean;onChange:(enabled:boolean)=>void;disabled?:boolean}){
 return <label className="kids-option"><UsersRound className="family-symbol" size={20} aria-hidden="true"/><span className="kids-option-text"><strong>Family Friendly</strong></span><input type="checkbox" role="switch" aria-label="Family Friendly" checked={enabled} disabled={disabled} onChange={e=>onChange(e.target.checked)}/><span className="kids-switch" aria-hidden="true"><span className="kids-switch-knob"/></span></label>;
}

