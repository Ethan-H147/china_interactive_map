import assert from 'node:assert/strict';

const places=[['china','510700'],['japan','JP-13'],['korea','KR-11'],['nigeria','NG025'],['singapore','SG-TM']];
export default places.map(([country,code])=>({name:'Ctrl-click place names in each Wikipedia language for '+country,options:{width:1280,height:900},async run(p,base){
 await p.send('Page.addScriptToEvaluateOnNewDocument',{source:'window.opened=[];window.open=(...args)=>window.opened.push(args)'});
 async function check(id,lang,title){
  const [x,y]=await p.evaluate(`(()=>{
   const el=document.querySelector('#${id}'),range=document.createRange();
   el.scrollIntoView({block:'nearest',behavior:'instant'});
   range.selectNodeContents(el.firstChild);
   const r=range.getClientRects()[0];
   return [r.left+r.width/2,r.top+r.height/2];
  })()`);
  for(const modifiers of [0,2]){
   for(const type of ['mousePressed','mouseReleased'])await p.send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,x,y,modifiers});
   const opened=await p.evaluate('window.opened.splice(0)');
   assert.equal(opened.length,modifiers?1:0,id);
   if(!modifiers)continue;
   const [[url,target,features]]=opened,article=new URL(url);
   assert.equal(target,'_blank');assert(features.includes('noopener'));
   assert.equal(article.origin,'https://'+lang+'.wikipedia.org');
   assert.equal(article.searchParams.get('search')||decodeURIComponent(article.pathname.slice(6)),title);
  }
  assert.equal(await p.evaluate(`getComputedStyle(document.querySelector('#${id}')).textDecorationLine`),'none');
 }
  await p.open(base,'#'+country+(country==='china'?'/place='+code:''));
  if(country!=='china'){
   await p.evaluate(`currentAtlas().restore('${code}')`);
   await p.settle();
  }
  assert.equal(String(await p.evaluate('captureView().selection')),code);
  assert(!await p.evaluate('!!document.querySelector("#region-articles,#j-article,#j-article-local")'));
  if(country==='china'){
   await check('selection-name','en','Mianyang');
   await p.evaluate('AtlasSettings.setSettings({localNameFirst:true})');
   await check('selection-chinese','zh','绵阳市');
  }else if(country==='japan'){
   await check('j-selection-name','en','Tokyo');
   await check('j-selection-local','ja','東京都');
  }else if(country==='korea'){
   await check('k-selection-name','en','Seoul');
   await check('k-selection-chinese','ko','서울특별시');
   for(const [id,en,ko] of [['KR-51','Gangwon_Province,_South_Korea','강원특별자치도'],['KP-356535','Kangwon_Province,_North_Korea','강원도_(조선민주주의인민공화국)']]){
    await p.evaluate(`currentAtlas().restore('${id}')`);
    await p.settle();
    await check('k-selection-name','en',en);
    await check('k-selection-chinese','ko',ko);
    await check('k-selection-hanja-name','ko',ko);
   }
  }else if(country==='nigeria')await check('ng-name','en','Lagos State');
  else{
   await check('sg-selection-name','en','Tampines');
   await check('sg-selection-local span[lang=zh]','zh','淡滨尼');
   await p.evaluate('AtlasSettings.setSettings({localNameFirst:true})');
   await check('sg-selection-name','zh','淡滨尼');
   await check('sg-selection-local span[lang=en]','en','Tampines');
  }
  await p.screenshot('place-article-'+country);
}}));
