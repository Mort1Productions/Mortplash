// Mortplash-specific .xlsx exchange format. No formulas, macros, external
// links or arbitrary worksheet evaluation. All exported cells are text.
import {zipStore,unzipWorkbook} from './question-bank-zip.mjs';
export const sheets=['Quiz General','Quiz Themes','Quiz True-False','Classic General','Classic Themes'];
export const headers=['ID','Revision','Mode','Pool','Category','Difficulty','Visibility','Status','EN Question','EN Correct','EN Alternative 1','EN Alternative 2','EN Alternative 3','EN Explanation','NB Question','NB Correct','NB Alternative 1','NB Alternative 2','NB Alternative 3','NB Explanation','Source'];
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const prefix='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const escape=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const col=i=>String.fromCharCode(65+i);
export function sheetFor(r){return r.mode==='quiz'?(r.pool==='theme'?sheets[1]:r.pool==='truth'?sheets[2]:sheets[0]):r.pool==='theme'?sheets[4]:sheets[3];}
const language=v=>[v.question,v.answer,...Array.from({length:3},(_,i)=>v.alternatives[i]??''),v.explanation];
export function recordCells(r){return [r.id,String(r.revision),r.mode,r.pool,r.category,r.difficulty,r.visibility,r.status,...language(r.content.en),...language(r.content.nb),r.content.source];}
export function cellsRecord(c,sheet){
 const [id,revision,mode,pool,category,difficulty,visibility,status]=c;
 if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(id)||!/^[0-9]{1,9}$/.test(revision)||!['quiz','classic'].includes(mode)||!['general','theme','truth','finale'].includes(pool)||!['easy','medium','hard','unrated'].includes(difficulty)||!['public','private'].includes(visibility)||!['draft','reviewed','disabled'].includes(status))throw Error('Invalid metadata: '+id);
 if((mode==='quiz'&&pool==='finale')||(mode==='classic'&&pool==='truth')||!category.trim()||category.length>100)throw Error('Invalid pool/category: '+id);
 const lang=i=>({question:c[i],answer:c[i+1],alternatives:c.slice(i+2,i+5).filter(x=>x!==''),explanation:c[i+5]});
 const r={id,revision:Number(revision),mode,pool,category,difficulty,visibility,status,content:{en:lang(8),nb:lang(14),source:c[20]}};
 if(sheetFor(r)!==sheet)throw Error('Record is on the wrong sheet: '+id);
 if(!r.content.en.question.trim())throw Error('Missing English question: '+id);
 return r;
}
export function buildWorkbook(records){
 if(records.length>10000)throw Error('Workbook record limit exceeded.');
 const files={};
 files['[Content_Types].xml']=prefix+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>';
 files['_rels/.rels']=prefix+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>';
 files['xl/workbook.xml']=prefix+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+s+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
 files['xl/_rels/workbook.xml.rels']=prefix+'<Relationships xmlns="'+pkg+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId6" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>';
 files['xl/styles.xml']=prefix+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF483078"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 for(const [i,s] of sheets.entries()){
  const rows=[headers,...records.filter(r=>sheetFor(r)===s).map(recordCells)];
  files['xl/worksheets/sheet'+(i+1)+'.xml']=prefix+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>'+headers.map((h,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+(/Question|Explanation|Source/.test(h)?48:/Alternative|Correct/.test(h)?24:j===0?24:16)+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows.map((r,k)=>'<row r="'+(k+1)+'">'+r.map((v,j)=>'<c r="'+col(j)+(k+1)+'" t="inlineStr" s="'+(k?1:2)+'"><is><t xml:space="preserve">'+escape(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:U'+rows.length+'"/></worksheet>';
 }
 return zipStore(files);
}
const nodes=(root,name)=>Array.from(root.getElementsByTagNameNS('*',name));
const first=(root,name)=>nodes(root,name)[0];
function xml(text){if(!text||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Invalid workbook XML.');const d=new DOMParser().parseFromString(text,'application/xml');if(d.getElementsByTagName('parsererror').length)throw Error('Invalid workbook XML.');return d;}
function rich(n){return nodes(n,'t').filter(t=>!t.closest('rPh')).map(t=>t.textContent??'').join('');}
export async function readWorkbook(bytes){
 const read=await unzipWorkbook(bytes),wb=xml(await read('xl/workbook.xml')),rels=xml(await read('xl/_rels/workbook.xml.rels'));
 const shared=await read('xl/sharedStrings.xml');const strings=shared?nodes(xml(shared),'si').map(rich):[];
 const records=[],ids=new Set(),seenSheets=new Set();
 for(const s of nodes(wb,'sheet')){
  const name=s.getAttribute('name');if(!sheets.includes(name))throw Error('Unexpected sheet: '+name);
  if(seenSheets.has(name))throw Error('Duplicate sheet.');seenSheets.add(name);
  const id=s.getAttributeNS(rel,'id'),r=nodes(rels,'Relationship').find(x=>x.getAttribute('Id')===id);
  const target=r?.getAttribute('Target')??'',path=target.startsWith('/')?target.slice(1):'xl/'+target;
  if(!r||r.getAttribute('TargetMode')==='External'||!/^xl\/worksheets\/[A-Za-z0-9_-]+\.xml$/.test(path))throw Error('Unsupported worksheet path.');
  const doc=xml(await read(path)),rowNodes=nodes(doc,'row');let gotHeader=false;
  for(const row of rowNodes){
   const cells=Array(headers.length).fill(''),used=new Set();
   for(const c of nodes(row,'c')){
    if(first(c,'f'))throw Error('Formulas are not allowed in the question workbook.');
    const ref=c.getAttribute('r')??'',m=ref.match(/^([A-U])([1-9][0-9]*)$/);
    if(!m){if(first(c,'v')||first(c,'is'))throw Error('Unexpected workbook column.');continue;}
    if(m[2]!==row.getAttribute('r'))throw Error('Invalid cell reference.');
    const index=m[1].charCodeAt(0)-65;if(used.has(index))throw Error('Duplicate cell.');used.add(index);
    const type=c.getAttribute('t'),v=first(c,'v')?.textContent??'';
    if(type==='inlineStr')cells[index]=rich(c);
    else if(type==='s'){if(!/^\d+$/.test(v)||Number(v)>=strings.length)throw Error('Invalid shared string.');cells[index]=strings[Number(v)];}
    else if(!type||['n','str'].includes(type))cells[index]=v;
    else if(type==='b')cells[index]=v==='1'?'TRUE':'FALSE';
    else throw Error('Unsupported cell type.');
   }
   if(cells.every(x=>x===''))continue;
   if(!gotHeader){if(cells.some((x,i)=>x!==headers[i]))throw Error('Column headers changed in '+name+'.');gotHeader=true;continue;}
   const record=cellsRecord(cells,name);
   if(ids.has(record.id))throw Error('Duplicate workbook ID: '+record.id);ids.add(record.id);records.push(record);
   if(records.length>10000)throw Error('Workbook record limit exceeded.');
  }
  if(!gotHeader)throw Error('Missing headers: '+name);
 }
 if(seenSheets.size!==sheets.length)throw Error('Missing Question Bank worksheets.');
 return records;
}
