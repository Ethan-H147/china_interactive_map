// Native forms share one display policy; quiz aliases retain every source form.
export const regionalNameKey=value=>String(value||'').normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
// Map language selectors use endonyms and only include selectable languages.
// Place captions also need languages found only in the gazetteer.
const captions={
 se:'Northern Sámi',sma:'Southern Sámi',smj:'Lule Sámi',smn:'Inari Sámi',sms:'Skolt Sámi',fkv:'Kven',
 ab:'Abkhaz',os:'Ossetian',ckb:'Central Kurdish',ku:'Kurdish',vro:'Võro'
};
const english=new Intl.DisplayNames('en',{type:'language',fallback:'none'});
export function languageCaption(lang){
 if(captions[lang])return captions[lang];
 try{return english.of(lang)||'';}catch{return '';}
}
function dictionaryNames(names,shown){
 const forms=[];
 for(const [lang,value] of Object.entries(names||{})){
  const text=typeof value==='string'?value:value?.name;
  if(!text||value?.type==='historical language label'||shown.has(regionalNameKey(text)))continue;
  forms.push({lang,text,language:languageCaption(lang)});
 }
 return forms;
}
export function regionalNameRows(record,shownNames=[record.en,record.local]){
 const shown=new Set(shownNames.map(regionalNameKey).filter(Boolean)),rows=new Map();
 const candidates=(record.regionalNames??dictionaryNames(record.names,shown)).filter(name=>regionalNameKey(name.text));
 const languageOf=name=>name.code||name.lang||name.language;
 const multiple=new Set(candidates.map(languageOf)).size>1;
 for(const name of candidates){
  const text=regionalNameKey(name.text);if(!multiple&&shown.has(text))continue;
  const key=languageOf(name)+'\0'+text;
  const language=name.language&&name.language!==name.lang?name.language:languageCaption(name.lang||name.code);
  if(!rows.has(key))rows.set(key,{...name,language,languages:[language]});
 }
 return [...rows.values()];
}
// Language labels are plain text. Source references remain in the coverage data.
export function renderRegionalNames(container,record,{collapseAfter=3,shownNames,document:doc=document}={}){
 container.replaceChildren();const names=regionalNameRows(record,shownNames),other=record.otherLanguages||[],count=names.length+other.length;if(!count)return;
 let body=container;
 if(count>collapseAfter){const details=doc.createElement('details'),summary=doc.createElement('summary');details.className='regional-name-details';summary.textContent='Regional languages ('+(names.reduce((total,name)=>total+name.languages.length,0)+other.length)+')';details.append(summary);body=doc.createElement('div');body.className='regional-name-list';details.append(body);container.append(details);}
 for(const name of names){
  const row=doc.createElement('p'),text=doc.createElement('bdi'),label=doc.createElement('span');
  row.className='regional-name-row';text.lang=name.lang||name.code;text.dir=name.dir||'auto';text.textContent=name.text;
  label.textContent=name.language+(name.romanized?' · romanized':'');label.lang='en';label.className='name-caption';
  row.append(label,doc.createTextNode(' '),text);body.append(row);
 }
 if(other.length){const paragraph=doc.createElement('p'),title=doc.createElement('span');paragraph.className='regional-language-coverage';title.textContent='Other regional languages: ';paragraph.append(title);other.forEach((language,i)=>{if(i)paragraph.append(doc.createTextNode(', '));const label=doc.createElement('span');label.textContent=language.language;label.lang='en';paragraph.append(label);});body.append(paragraph);}
}
