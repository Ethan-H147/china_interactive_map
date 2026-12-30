import assert from 'node:assert/strict';
import {load} from './geo-index.mjs';
import {wikipediaArticle} from '../dist/country-page.mjs';

const read=name=>load('dist/data/'+name);
function check(language,title,url){
 assert(title&&typeof title==='string'&&title.trim()===title,title);
 const link=new URL(url||wikipediaArticle(language,title));
 assert.equal(link.origin,'https://'+language+'.wikipedia.org');
 assert(link.pathname.startsWith('/wiki/')&&!link.search);
 assert.equal(decodeURIComponent(link.pathname.slice(6)).replaceAll('_',' '),title.split('#')[0]);
 assert(!/\(disambiguation\)|^Special:|消歧义|曖昧さ回避/i.test(title),title);
}
const cn={...read('region-articles.json').regions,...read('china-county-names.json').articles};
const {provinces,subdivisions}=read('china-regions.json');
const regions=[...provinces,...subdivisions,...read('china-counties-regions.json').districts,...read('taiwan-townships/index.json').districts];
for(const lang of ['en','zh']){
 const urls=new Set();
 for(const {properties:p} of regions){
  const article=cn[p.adcode]?.[lang];
  assert(article,p.adcode+' '+lang);
  check(lang,article.title,article.url);
  urls.add(article.url);
 }
 assert.equal(urls.size,regions.length);
}
const japan=read('japan-local/catalogue.bin');
const facts=read('japan-facts.json');
for(const {properties:p} of read('japan-boundaries.bin').first.features){
 const link=facts[p.id].article;
 check('en',decodeURIComponent(link.split('/wiki/')[1]).replaceAll('_',' '),link);
 check('ja',p.ja);
}
for(const p of japan.records){
 const a=japan.articles[p.id];
 check('ja',a.ja);
 assert.equal(a.ja.split(' (')[0],p.ja,p.id);
 check('en',a.en);
 if(a.en.includes('#'))assert(p.disputed&&a.en.startsWith('Nemuro Subprefecture#'));
}
const us=read('europe/united-states/catalogue.bin');
let states=0,counties=0,cities=0,consolidated=0;
for(const p of us.records){
 const article=us.articles[p.id];
 if(p.level===1){if(p.kind==='State')states++;}
 else if(p.level===2)counties++;
 else if(p.kind==='City')cities++;
 else if(p.kind==='Consolidated city')consolidated++;
 else{assert.equal(article,undefined,p.id);continue;}
 check('en',article);
 if(p.level===3)assert(p.incorporated&&!/\(town\)|\(CDP\)|unincorporated area/i.test(article),p.id);
}
assert.deepEqual([states,counties,cities,consolidated],[50,3235,10232,8]);
assert.equal(us.articles['US-NY'],'New York (state)');
assert.equal(us.articles['US-PLACE-3651000'],'New York City');
assert.equal(us.articles['US-PLACE-5572725'],'Seymour (city), Outagamie County, Wisconsin');
console.log('Place article coverage verified for',regions.length,'China map units,',japan.records.length+47,'Japan map units and',Object.keys(us.articles).length,'US records.');
