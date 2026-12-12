import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pronunciationIndex} from './build-pronunciation-index.mjs';
import {placePronunciations} from '../dist/place-pronunciations.mjs';
import {getPlacePronunciations,hasPlacePronunciations,pronunciationNameAliases} from '../dist/pronunciation-names.mjs';

const source=await readFile(new URL('../dist/pronunciation-index.mjs',import.meta.url),'utf8');
assert.equal(source.replaceAll('\r\n','\n'),pronunciationIndex(placePronunciations),'Regenerate the runtime pronunciation index');
const counts=new Map();
for(const entry of Object.values(placePronunciations)){
 const {country,id,text}=entry,key=country+':'+id,index=counts.get(key)||0;
 counts.set(key,index+1);
 assert(hasPlacePronunciations(country));
 const actual=getPlacePronunciations(country,id)[index];
 for(const field of ['country','id','text','src','language','locale','nameSource'])assert.equal(actual[field],entry[field],key+' '+field);
 assert(pronunciationNameAliases({id}).includes(text),key);
}
console.log('Verified '+Object.keys(placePronunciations).length+' pronunciation variants and aliases.');
