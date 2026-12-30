import assert from 'node:assert/strict';
export default [false,true].map(mobile=>({
 name:'Zhejiang quiz setup count and record '+(mobile?'phone':'desktop'),
 options:{width:mobile?390:1280,height:900,mobile},
 async run(p,base){
  await p.open(base,'#china');
  await p.tap('#account-open');
  assert(!await p.evaluate("document.getElementById('atlas-account').textContent.includes('Unfinished rounds')"));
  await p.tap('#account-close');
  await p.tap('#tab-quiz');
  const change=(id,value)=>p.evaluate(`(()=>{const e=document.getElementById('${id}');e.value='${value}';e.dispatchEvent(new Event('change'))})()`);
  await change('cn-quiz-level','prefectures');
  await change('cn-prefectures-quiz-scope','330000');
  await change('cn-prefectures-quiz-type','name');
  const setup='#cn-prefectures-quiz-panel [data-q=setup]';
  const read=part=>p.evaluate(`document.querySelector('${setup} [data-q=${part}]').textContent`);
  assert.equal(await read('count'),'11 prefectures available');
  await p.evaluate("import('./quiz-records.mjs').then(({quizRecords})=>{quizRecords.best=()=>({bestCorrect:11,total:11,fastestMs:13900})})");
  await change('cn-prefectures-quiz-type','name');
  assert.match(await read('best'),/11\/11.*0:13\.9/s);
  assert(await p.evaluate(`document.querySelector('${setup}').scrollWidth<=document.querySelector('${setup}').clientWidth`));
  if(mobile)await p.evaluate(`document.querySelector('${setup} [data-q=best]').scrollIntoView({block:'end',behavior:'instant'})`);
  await p.screenshot('quiz-zhejiang-'+(mobile?'phone':'desktop'));
 }
}));
