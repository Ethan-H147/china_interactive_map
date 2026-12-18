import assert from 'node:assert/strict';

export default [false,true].map(mobile=>({
 name:'Subdivision lists leave space before comparison actions on '+(mobile?'phone':'desktop'),
 options:mobile?{width:390,height:844,mobile}:{width:1280,height:900},
 async run(p,base){
  const gaps={};
  for(const [name,route,prefix,place] of [
   ['North Gyeongsang','korea','k-','KR-47'],
   ['Pyongyang',null,'k-','KP-356443'],
   ['Japan','japan','j-'],
   ['Sichuan','china/place=510000','']
  ]){
   if(route)await p.open(base,'#'+route);
   if(prefix){
    await p.evaluate(place?`currentAtlas().restore('${place}')`:"currentAtlas().restore(document.getElementById('j-province').options[1].value)");
    await p.settle();
   }
   const list=prefix==='j-'?'j-children':prefix+'region-list';
   await p.evaluate(`document.getElementById('${prefix}subdivisions').open=true`);
   await p.waitFor(`document.querySelector('#${list} button')?.getClientRects().length && document.getElementById('${prefix}compare-place').getClientRects().length`);
   const measure=button=>p.evaluate(`document.getElementById('${button}').getBoundingClientRect().top-document.getElementById('${list}').getBoundingClientRect().bottom`);
   gaps[name]=await measure(prefix+'compare-place');
   if(name==='Japan'){
    assert(await p.evaluate("document.getElementById('j-children-more').getClientRects().length"));
    gaps['Japan show more']=await measure('j-children-more');
   }
   if(name==='North Gyeongsang'||name==='Japan'){
    const id=name==='Japan'?'j-children-more':'k-compare-place';
    await p.evaluate(`document.getElementById('${id}').scrollIntoView({block:'end',behavior:'instant'})`);
    await p.screenshot('subdivision-spacing-'+prefix+(mobile?'phone':'desktop'));
   }
  }
  console.log(gaps);
  for(const [name,gap] of Object.entries(gaps))assert(gap>=12,name+' gap was '+gap+'px');
 }
}));
