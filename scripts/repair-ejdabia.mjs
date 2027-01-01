import assert from 'node:assert/strict';
import {polygons} from './geo-index.mjs';

// Reconciliation left Ejdabia owning strips of the Egyptian frontier beyond
// both district junctions. Split the existing frontier at the original
// district latitudes, keeping every inland vertex and the international line.
export function repairEjdabia(regions){
 const ring=id=>polygons(regions.features.find(f=>f.properties.id===id).geometry)[0][0];
 const ej=ring('LY0105'),tobruk=ring('LY0104'),alkufra=ring('LY0107');
 const index=(path,x,y)=>path.findIndex(p=>p[0]===x&&p[1]===y);
 const start=index(ej,25,27.049711),end=index(ej,25,28.093218);
 if(start<0&&end<0)return;
 const turn=index(ej,24.968791,29.319851);
 assert(start>=0&&start<turn&&turn<end&&ej[start+1][1]===26.938307);
 const frontier=ej.slice(start+1,turn+1);
 // Small intersection on the retained Libya–Egypt line before Tobruk resumes.
 frontier.push([24.95853,29.342065]);
 function split(y){
  const i=frontier.findIndex(p=>p[1]>y);
  assert(i>0);
  const [x0,y0]=frontier[i-1],[x1,y1]=frontier[i];
  frontier.splice(i,0,[x0+(x1-x0)*(y-y0)/(y1-y0),y]);
  return i;
 }
 const south=split(27.049711),north=split(28.093218);
 const a=index(alkufra,25,26.938307),b=index(tobruk,25,28.093218),c=index(tobruk,24.958525,29.342078);
 assert(a>=0&&alkufra[a+1][1]===27.049711&&b>=0&&c>b);
 alkufra.splice(a,2,...frontier.slice(0,south+1));
 ej.splice(start,end-start+1,...frontier.slice(south,north+1));
 tobruk.splice(b,c-b,...frontier.slice(north));
}
