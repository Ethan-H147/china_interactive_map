import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';

// State names, NPC Annex 3 totals and NBS Table 1 nominal GDP in millions of naira.
// FCT Abuja and FCT_Abuja both refer to the whole Federal Capital Territory.
const rows=[
 ['Abia',4232255,3541714.28],
 ['Adamawa',5017720,4693782.28],
 ['Akwa Ibom',5044286,9065919.06],
 ['Anambra',6061011,7964923.67],
 ['Bauchi',8529872,7594754.24],
 ['Bayelsa',2583352,4697008.39],
 ['Benue',6259867,8081188.79],
 ['Borno',6207654,3423667.51],
 ['Cross River',4490963,5917107.79],
 ['Delta',5737314,14622647.38],
 ['Ebonyi',3315180,5171096.15],
 ['Edo',4874613,7543751.16],
 ['Ekiti',3667047,4616878.04],
 ['Enugu',4768489,5595015.14],
 ['Federal Capital Territory',3171148,9366001.78],
 ['Gombe',4058199,3140286.83],
 ['Imo',5548808,6866516.53],
 ['Jigawa',7687056,4308045.56],
 ['Kaduna',9249537,10298851.33],
 ['Kano',15671491,15127783.51],
 ['Katsina',10661373,7080570.98],
 ['Kebbi',5711801,4105959.48],
 ['Kogi',4557686,5962635.80],
 ['Kwara',3626882,7870710.04],
 ['Lagos',13710862,33051651.12],
 ['Nasarawa',2948849,3878963.46],
 ['Niger',6965970,7025462.02],
 ['Ogun',6512195,12251584.99],
 ['Ondo',5422399,8771429.85],
 ['Osun',4494970,7417105.99],
 ['Oyo',8127483,11792945.76],
 ['Plateau',4807502,5834761.98],
 ['Rivers',7616859,10472383.82],
 ['Sokoto',6501265,5173953.93],
 ['Taraba',3689513,4480567.61],
 ['Yobe',3728525,3049971.86],
 ['Zamfara',5990131,3496430.48],
];
const exchangeRate=645.19;
const sources={
 npc2023:{title:'National Population Commission, Demographic Bulletin 2023, Annex 3',url:'https://microdata.nigerianstat.gov.ng/index.php/catalog/182/download/1392/Demographic%20Bulletin%202023.pdf#page=35'},
 nbs2023:{title:'National Bureau of Statistics, Nominal Gross Domestic Product by State, 2019–2023, Table 1',url:'https://stategdp.org.ng/nominal.pdf#page=1'},
 ngExchange:{title:'World Bank, official exchange rate for Nigeria',url:'https://data.worldbank.org/indicator/PA.NUS.FCRF?locations=NG'}
};
export const coverageNote='Population figures are 2023 projections based on the 2006 census. Nominal GDP covers 2023. Both series cover the states and the FCT only.';
export function nigeriaStatistics(records){
 const byName=new Map(records.filter(r=>r.level===1).map(r=>[r.en,r.id]));
 const statistics={};
 for(const [name,people,millions] of rows){
  const id=byName.get(name);
  assert(id&&!statistics[id],'Unmatched or duplicate state: '+name);
  const value=Math.round(millions*1e6);
  const money={currency:'NGN',year:2023,source:'nbs2023',exchangeRate,exchangeSource:'ngExchange'};
  statistics[id]={
   population:{value:people,year:2023,method:'projection',periodLabel:'2023 projection',source:'npc2023',note:'Based on the 2006 population and housing census.'},
   gdp:{...money,value,usd:value/exchangeRate,status:'estimate',note:'Nominal state GDP at current prices.'},
   gdpPerCapita:{...money,value:value/people,usd:value/people/exchangeRate,method:'calculated',populationSource:'npc2023',populationYear:2023,populationValue:people,note:'Nominal GDP divided by projected population.'}
  };
 }
 assert.equal(byName.size,37);
 assert.equal(Object.keys(statistics).length,37);
 return {statistics,statisticsSources:sources};
}

// Refresh statistics independently of boundary preparation.
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=new URL('../dist/data/europe/nigeria/',import.meta.url);
 const file=new URL('statistics.json',dir),data=JSON.parse(fs.readFileSync(file));
 const records=Object.entries(data.regions).map(([key,r])=>({id:key.split(':')[1],en:r.name,level:r.level}));
 const {statistics}=nigeriaStatistics(records);
 for(const [id,metrics] of Object.entries(statistics))Object.assign(data.regions['nigeria:'+id],metrics);
 Object.assign(data.sources,sources);
 fs.writeFileSync(file,JSON.stringify(data));
}
