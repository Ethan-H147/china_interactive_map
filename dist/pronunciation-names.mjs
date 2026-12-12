import {pronunciationRows} from './pronunciation-index.mjs';
const byPlace=new Map(),byId=new Map(),countries=new Set();
for(const [country,id,text,language,locale,src,nameSource] of pronunciationRows){
 const entry={country,id,text,language,locale:locale??undefined,nameSource,src:src??`audio/pronunciation/${country}/${language}/${id}.mp3`};
 const key=entry.country+':'+entry.id;
 if(!byPlace.has(key))byPlace.set(key,[]);byPlace.get(key).push(entry);
 if(!byId.has(entry.id))byId.set(entry.id,[]);byId.get(entry.id).push(entry.text);
 countries.add(entry.country);
}
export const getPlacePronunciations=(country,id)=>byPlace.get(country+':'+id)||[];
export const hasPlacePronunciations=country=>countries.has(country);
export const pronunciationNameAliases=record=>byId.get(String(record.id||record.code))||[];
