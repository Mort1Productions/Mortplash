import { useLocale } from "./locale";
export type QuestionLanguage = 'en' | 'nb';
export function questionLanguageName(value?: QuestionLanguage) { return value==='nb' ? 'Norwegian (Bokmål)' : 'English'; }

export function QuestionLanguagePicker({value,onChange,disabled=false,name='question-language'}: {value:QuestionLanguage;onChange:(value:QuestionLanguage)=>void;disabled?:boolean;name?:string}) {
  const {t}=useLocale();
  return <fieldset className="question-language-picker" disabled={disabled}><legend>{t("Spørsmålsspråk","Question language")}</legend><div>{(['nb','en'] as const).map(language=><label key={language} className={language===value ? 'language-choice language-choice-selected' : 'language-choice'}><input type="radio" name={name} value={language} checked={value===language} onChange={()=>onChange(language)}/><strong>{questionLanguageName(language)}</strong></label>)}</div></fieldset>;
}
