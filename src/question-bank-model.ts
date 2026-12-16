export type BankLanguage={question:string;answer:string;alternatives:string[];explanation:string};
export type BankRecord={id:string;mode:'quiz'|'classic';pool:'general'|'theme'|'truth'|'finale';category:string;difficulty:'easy'|'medium'|'hard'|'unrated';visibility:'public'|'private';status:'draft'|'reviewed'|'disabled';revision:number;content:{en:BankLanguage;nb:BankLanguage;source:string}};
export const emptyLanguage=():BankLanguage=>({question:'',answer:'',alternatives:[],explanation:''});
export function newBankRecord():BankRecord{return {id:crypto.randomUUID(),mode:'quiz',pool:'general',category:'General knowledge',difficulty:'unrated',visibility:'public',status:'draft',revision:0,content:{en:emptyLanguage(),nb:emptyLanguage(),source:''}};}
export function validateBankRecord(r:BankRecord):string{
 if(!r.category.trim()||!r.content.en.question.trim())return 'Category and English question are required.';
 if(r.status==='reviewed'&&!r.content.nb.question.trim())return 'Both languages are required for review.';
 for(const lang of ['en','nb'] as const){
  const v=r.content[lang];
  if(r.mode==='classic'){if(v.answer||v.alternatives.length)return 'Classic prompts cannot contain quiz answers.';continue;}
  if(!v.question.trim()&&!v.answer.trim()&&!v.alternatives.length&&lang==='nb'&&r.status!=='reviewed')continue;
  const expected=r.pool==='truth'?1:3;
  const options=[v.answer,...v.alternatives].map(x=>x.trim().toLowerCase());
  if(!v.question.trim()||v.alternatives.length!==expected||options.some(x=>!x)||new Set(options).size!==expected+1)return 'Each Quiz language needs a question and distinct answer options.';
  if(r.pool==='truth'&&options.some(x=>!(lang==='en'?['true','false']:['sant','usant']).includes(x)))return 'Use True/False or Sant/Usant.';
  if(r.status==='reviewed'&&(!v.explanation.trim()||!r.content.source.trim()||r.difficulty==='unrated'))return 'Reviewed Quiz questions need explanations, a source and difficulty.';
 }
 if(r.pool==='truth'&&r.content.nb.question.trim()&&((r.content.en.answer.trim().toLowerCase()==='true')!==(r.content.nb.answer.trim().toLowerCase()==='sant')))return 'True/False answers must agree across languages.';
 return '';
}
