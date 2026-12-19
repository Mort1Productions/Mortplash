import {Languages} from 'lucide-react';
export type QuestionLanguage = 'en' | 'nb';
export function questionLanguageName(value?: QuestionLanguage) { return value==='nb' ? 'Norwegian (Bokmål)' : 'English'; }

export function QuestionLanguagePicker({value,onChange,disabled=false,name='question-language'}: {value:QuestionLanguage;onChange:(value:QuestionLanguage)=>void;disabled?:boolean;name?:string}) {
  return <fieldset className="question-language-picker compact-language-picker" disabled={disabled}>
    <legend className="visually-hidden">Question language</legend>
    <div className="language-picker-row">
      <span className="language-picker-label"><Languages size={19} aria-hidden="true"/>Questions</span>
      <div className="language-segments">
        {(['en','nb'] as const).map(language=><label key={language} title={questionLanguageName(language)} className={language===value?'language-choice language-choice-selected':'language-choice'}>
          <input type="radio" name={name} value={language} aria-label={questionLanguageName(language)} checked={value===language} onChange={()=>onChange(language)}/>
          <span className="language-flag" aria-hidden="true">{language==='en'?'🇬🇧':'🇳🇴'}</span>
          <strong aria-hidden="true">{language==='en'?'EN':'NO'}</strong>
        </label>)}
      </div>
    </div>
  </fieldset>;
}
