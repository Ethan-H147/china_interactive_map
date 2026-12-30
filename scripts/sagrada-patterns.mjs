// Draw the fine inlay, leadwork and ashlar at build time. Each seamless panel
// is embedded once in the GLB, then wrapped round the corresponding stone bays.
import sharp from 'sharp';

const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const at=(x,y,s,r,body)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${body}</g>`;
const path=(d,fill,stroke='none',w=1)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const circle=(x,y,r,fill,stroke='none',w=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const gems=['#49bcb7','#224b85','#93dadd','#ffbf42','#c4432b','#f48432','#f5df8a'];
function rose(x,y,r,n=12){
 const spoke=path('M0 -18Q-21 -68 0 -83Q21 -68 0 -18','#2e5263','#f8d797',4);
 return at(x,y,r/100,0,circle(0,0,98,'#543325','#fff0bf',4)+circle(0,0,90,'#172c35','#ac8051',5)+
 repeat(n,i=>at(0,0,1,360*i/n,spoke+path('M0 -30L-8 -61L0 -75L8 -61Z',gems[(i+3)%7])+circle(0,-51,4,'#fff1a1')))+
 circle(0,0,23,'#9b3426','#ffeabc',5)+circle(0,0,12,'#ffcf40'));
}
// Match the lanterns and the nave. Model the depth of the bell openings
// with the darker stops, keeping the exposed stone in the same palette.
export const sandstone={face:'#efdfc4',edge:'#fff1d7',weathered:'#dec9aa',recess:'#b79d7d'};
const grads=`<defs>
<linearGradient id="stone"><stop stop-color="${sandstone.recess}"/><stop offset=".12" stop-color="${sandstone.edge}"/><stop offset=".42" stop-color="${sandstone.face}"/><stop offset=".85" stop-color="${sandstone.weathered}"/><stop offset="1" stop-color="#b49d80"/></linearGradient>
<linearGradient id="light" x2="0" y2="1"><stop stop-color="#534639"/><stop offset=".6" stop-color="#907a64"/><stop offset="1" stop-color="${sandstone.weathered}"/></linearGradient>
<linearGradient id="edge"><stop stop-color="#ac7953"/><stop offset=".22" stop-color="#fff1cb"/><stop offset=".46" stop-color="#fff6db"/><stop offset=".8" stop-color="#d1aa78"/><stop offset="1" stop-color="#ffeec8"/></linearGradient>
</defs>`;
function ashlar(w,h,size,background){
 let seed=431;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 return `<rect width="100%" height="100%" fill="${background}"/>`+
 repeat(Math.ceil(h/size),i=>repeat(1+Math.ceil(w/size/2),j=>
 `<rect x="${(2*j-i%2)*size}" y="${i*size}" width="${size*2-.7}" height="${size-.7}" fill="${rand()>.5?'#fff9df':'#4a251c'}" opacity="${rand()*.19}"/>`+
 path(`M${(2*j-i%2)*size} ${i*size}h${size*2}v${size}`,'none','#75493344',.85)));
}
function belfry(){
 // Two staggered groups per repeat, with a dark chamfer inside each hood.
 return ashlar(384,1536,16,sandstone.face)+repeat(4,j=>at(96*j,0,1,0,
 path('M0 0H96V1536H0Z','url(#stone)')+repeat(16,i=>at(0,i*96,1,0,
 path('M0 0H96M0 32H96M0 64H96','none','#937b6088',1)+
 path('M12 81Q15 9 48 1Q81 9 84 81Z',sandstone.recess,sandstone.edge,2)+
 path('M20 75L23 8H73L76 75Z','#57493c')+
 path('M28 73V14H68V73Z','#322c29')+
 path('M20 69L48 49L76 69L78 77H18Z','url(#light)')+
 path('M7 80L48 69L89 80L85 92H11Z','url(#stone)','#ffdf9d',2)+
 path('M7 83Q48 97 89 83L77 96H19Z','#9c8166')))))+
 repeat(3,k=>at(0,256+480*k,1,0,path('M0 0H384V28H0Z','#91613a','#ffcd67',2)+
 repeat(12,j=>at(16+32*j,14,1,0,path('M-12 0L0 -10L12 0L0 10Z',j%2?'#efb13d':'#fff0af')+circle(0,0,4,'#b96b24')))));
}
function ribs(){
 return ashlar(256,1536,34,'url(#stone)')+repeat(2,j=>at(j*128,0,1,0,
 path('M28 1440V265Q28 69 64 69Q100 69 100 265V1440Z','#9d856c',sandstone.edge,7)+
 path('M39 1415V285Q39 106 64 106Q89 106 89 285V1415Z','#483c34')+
 path('M29 1415L50 1315H86L99 1415Z',sandstone.recess)+
 rose(64,1481,41,8)));
}
function lantern(){
 return ashlar(384,1536,16,sandstone.face)+repeat(2,j=>repeat(8,i=>at(96+j*192,96+i*192,1,0,
 path('M0 -96L96 0L0 96L-96 0Z',i%2?'#b67d4518':'#ffdb981c',sandstone.recess,6)+
 path('M0 -90L88 0L0 90L-88 0Z','none',sandstone.edge,5)+
 path('M0 -79Q15 -19 48 0Q15 19 0 79Q-15 19 -48 0Q-15 -19 0 -79',sandstone.recess,sandstone.edge,5)+
 path('M0 -55L28 0L0 55L-28 0Z','#192833')+
 path('M0 -35L15 0L0 33L-15 0Z','#376878','#7daca9',2)+
 path('M0 -32V32M-15 0H15','none','#e4bd77',2)+
 circle(0,0,6,'#fdd16a'))));
}
function glass(){
 return ashlar(256,512,16,sandstone.weathered)+
 path('M6 506V228Q6 67 128 6Q250 67 250 228V506Z','#5a3928','#fae3ac',7)+
 path('M15 498V228Q15 78 128 22Q241 78 241 228V498Z','#162834','#996547',5)+
 rose(128,137,90)+repeat(3,k=>at(58+k*70,0,1,0,
 path('M-32 498V294Q-32 245 0 218Q32 245 32 294V498Z','#1b3744','#fbe1a5',5)+
 repeat(6,j=>at(0,292+35*j,1,0,
 path('M-24 0L0 -18L24 0L0 18Z',gems[(k*3+j)%7],'#22202b',3)+circle(0,0,7,'#fbd373','#583325',2)))+
 rose(0,263,20,7)))+path('M0 506H256','none','#fff3d3',9);
}
function portal(){
 // Paired bronze leaves under an inset fan of stone voussoirs.
 const vine=path('M0 0Q-15 -9 -1 -19Q16 -29 0 -41','none','#b59357',2.1)+
  path('M-7 -12Q-24 -11 -21 -26Q-7 -24 -7 -12M5 -25Q5 -37 19 -36Q19 -24 5 -25','#589078','#e6b86c',1.3);
 return ashlar(256,512,14,'#6c4732')+
  path('M6 510V220Q8 74 128 4Q248 74 250 220V510Z','#382620','#c19160',9)+
  repeat(22,i=>at(128,180,1,(i-10.5)*7.6,path('M-5 -77L-7 -122L7 -122L5 -77Z','#714b34','#b08455',1.5)))+
  rose(128,156,68,10)+
  repeat(2,i=>at(67+i*122,0,1,0,
   path('M-56 512V303Q-56 240 0 229Q56 240 56 303V512Z','#193b35','#d2aa70',6)+
   repeat(3,j=>repeat(5,k=>at(33*(j-1),502-41*k,1,0,vine)))+
   rose(0,278,25,8)+circle(i?-39:39,397,6,'#e0a94b')))+
  path('M1 229Q128 203 255 229','none','#eed29d',9);
}
function mosaic(){
 return ashlar(256,512,8,'#ffe8b6')+repeat(8,i=>repeat(16,j=>at(i*32+16,j*32+16,1,0,
 path('M0 -16L16 0L0 16L-16 0Z',gems[(i+Math.abs(j-7))%7],'#fff6d8',2))))+
 repeat(2,i=>at(i*128+64,256,1,0,path('M0 -248L54 -24L0 241L-54 -24Z','#f7eeda','#fff',6)+path('M0 -176L29 -24L0 171L-29 -24Z','#e1a12b')+rose(0,-24,29,8)));
}
function court(){
 return ashlar(768,768,12,'#d9ba91')+at(384,384,1,0,
 repeat(48,j=>at(0,0,1,j*7.5,path('M0 0L-25 -384H25Z',j%2?'#9e673733':'#fff9e344','#c69555',1.5)))+
 [260,285,313,349,372,380].map(r=>circle(0,0,r,'none','#9b723c',3)+circle(0,0,r+3,'none','#ffe5ad',2)).join('')+
 repeat(48,j=>at(0,0,1,j*7.5,path('M0 -318L18 -332L0 -345L-18 -332Z','#936644')+circle(0,-332,6,'#ffda82'))));
}
export async function makeInlays(){
 const list={portal:[256,512,portal],bells:[384,1536,belfry],piers:[256,1536,ribs],lantern:[384,1536,lantern],vitral:[256,512,glass],ceramic:[256,512,mosaic],court:[768,768,court],blocks:[256,512,()=>ashlar(256,512,16,sandstone.face)]};
 return new Map(await Promise.all(Object.entries(list).map(async([name,[w,h,draw]])=>{
  const source=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${grads}${draw()}</svg>`;
  // Power-of-two images let the WebGL 1 viewer filter fine details at card size.
  const pot=n=>2**Math.round(Math.log2(n));
  const png=await sharp(Buffer.from(source)).resize(pot(w),pot(h),{fit:'fill'}).png({palette:true,colours:128,dither:0}).toBuffer();
  return [name,png];
 })));
}
