import {russiaQuizDistricts, inRussiaQuizDistrict, districtBounds} from './russia-quiz-districts.mjs';
import {mapRoundDraft,restoreMapRound} from './quiz-drafts.mjs';
import {quizAnswerRow,quizResultCounts} from './quiz-answer-feedback.mjs';
import {nameParts,bilingualText} from './inline-typography.mjs';
import {createQuizInsets} from './quiz-insets.mjs';
import {getMapScene} from './map-scene.mjs';
import {createRound,answer,advance,score} from './quiz-engine.mjs';
import {ambiguousNameMessage,createNameRound,submitName,nameHint,nameScore,serializeNameRound,spellingWarning} from './name-quiz-engine.mjs';
import {answerSpecified,quizNamePlace} from './quiz-modes.mjs';
import {quizRecords} from './quiz-records.mjs';
import {quizPoolHash,quizTime} from './quiz-records-core.mjs';
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
export const firstLevelPool=(records,overseas=false,exclude=[],level=1)=>records.filter(r=>!exclude.includes(r.id)&&r.level===level&&r.bounds&&r.center&&!r.nonGeographic&&r.quizEligible!==false&&(overseas||!r.overseas));
const storageKey=(country,owner)=>'boundary-atlas-first-quiz-v2:'+(owner||'guest')+':'+country;
const read=(country,owner=quizRecords.accountId)=>{try{const data=JSON.parse(localStorage.getItem(storageKey(country,owner)));return data&&typeof data==='object'&&!Array.isArray(data)?data:{};}catch{return{};}};
const write=(country,value,owner=quizRecords.accountId)=>{try{localStorage.setItem(storageKey(country,owner),JSON.stringify(value));return true;}catch{return false;}};
// All division quizzes use the same UI and scoring. Adapters supply geography
// and restore the previous selection without moving the camera on exit.
export function createFirstLevelQuiz(map,host,adapter){
 const {country,sidebar,prefix}=adapter,definition=globalThis.AtlasCountries.countries[country];if(!definition.quiz||definition.quiz.mapQuiz&&!adapter.mapQuiz&&!adapter.config)return;
 const config=adapter.config||definition.quiz,plural=config.plural||definition.levelNames[0],singular=config.singular||'place';
 const tabs=sidebar.querySelector('.panel-tabs'),scroll=sidebar.querySelector('.sidebar-scroll'),tab=adapter.tab||node('button','Quiz'),panel=node('section');
 if(!adapter.tab){tab.id=prefix+'-tab-quiz';tab.type='button';tab.setAttribute('aria-pressed','false');tabs.append(tab);}tab.setAttribute('aria-controls',prefix+'-quiz-panel');panel.id=prefix+'-quiz-panel';panel.hidden=true;scroll.append(panel);
 panel.innerHTML=`<div data-q="setup"><h2 data-q="title"></h2><span data-q="scope-label" hidden></span><label class="field-label quiz-type-label" for="${prefix}-quiz-type">Quiz type<span data-q="count" class="quiz-note"></span></label><select id="${prefix}-quiz-type"><option value="find">Click the named place</option><option value="name">Type every name</option><option value="identify">Name the highlighted place</option></select><label class="field-label" data-q="length-label" for="${prefix}-quiz-length">Questions</label><select id="${prefix}-quiz-length"><option value="all" selected>All</option><option value="5">5</option><option value="10">10</option><option value="20">20</option></select><label data-q="overseas-option" class="quiz-toggle"><span>Include overseas territories</span><input data-q="overseas" type="checkbox"></label><label class="quiz-toggle"><span>Keep answer colors</span><input data-q="keep-colors" type="checkbox" checked></label><p data-q="practice" class="quiz-note" hidden>Practice only. Medals and trinkets require the full country.</p><button data-q="start" class="quiz-primary">Start quiz</button><button data-q="resume" class="quiz-text-button" hidden>Resume saved round</button><p data-q="best" class="quiz-note" hidden></p></div><div data-q="round" hidden><div class="quiz-progress"><span data-q="progress"></span><span data-q="score"></span><span data-q="timer" class="quiz-timer">0:00</span></div><div class="quiz-progress-track"><div data-q="bar"></div></div><div class="quiz-question-heading"><img data-q="question-image" class="quiz-club-crest" alt="" hidden><h2 data-q="question" class="first-quiz-question" tabindex="-1"></h2></div><p data-q="local" class="country-local"></p><p data-q="instruction" class="quiz-instruction"></p><form data-q="form" class="name-entry" hidden><label class="sr-only" for="${prefix}-quiz-answer">Answer</label><input id="${prefix}-quiz-answer" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="160" placeholder="Your answer"><button data-q="submit" class="quiz-primary" type="submit">Add</button></form><div data-q="feedback" class="quiz-feedback" role="status" hidden></div><div class="quiz-round-actions"><button data-q="reveal" class="quiet-button">Show answer</button><button data-q="hint" class="quiet-button" hidden>Hint</button><button data-q="view" class="quiet-button" hidden>View answer</button><button data-q="next" class="quiz-primary" hidden>Next question</button></div><label class="quiz-toggle quiz-color-toggle"><span>Keep answer colors</span><input data-q="keep-colors-live" type="checkbox" checked></label><div data-q="review" class="quiz-review"></div><button data-q="end" class="quiz-text-button">End quiz</button><button data-q="discard" class="quiz-text-button" hidden>Leave without saving</button></div>`;
 const $=name=>panel.querySelector('[data-q="'+name+'"]'),type=panel.querySelector('#'+prefix+'-quiz-type'),length=panel.querySelector('#'+prefix+'-quiz-length'),input=panel.querySelector('#'+prefix+'-quiz-answer');
 $('title').textContent=config.title||plural+' quiz';$('setup').setAttribute('aria-label',definition.en);
 const scopePicker=config.scopes?document.createElement('select'):null;
 if(scopePicker){scopePicker.id=prefix+'-quiz-scope';for(const scope of config.scopes){const option=new Option(scope.label,scope.id);bilingualText(option,scope.label);scopePicker.append(option);}const label=node('label',config.scopeLabel||'Country','field-label');label.htmlFor=scopePicker.id;label.append(scopePicker);$('scope-label').after(label);scopePicker.onchange=()=>{adapter.onScopeChange?.(scopePicker.value);setup();};}
 const rangePicker=country==='russia'&&[1,3].includes(config.level||1)?document.createElement('select'):null;
 if(rangePicker){
  const label=node('label','Range','field-label');
  rangePicker.id=prefix+'-quiz-range';label.htmlFor=rangePicker.id;
  rangePicker.append(new Option('Full country',''),...Object.keys(russiaQuizDistricts).map(name=>new Option(name,name)));
  label.append(rangePicker);(scopePicker?.parentElement||$('scope-label')).after(label);
  rangePicker.onchange=()=>{adapter.onScopeChange?.(scopePicker?.value);setup();};
 }
 const range=()=>rangePicker?.value||'';
 const storageCountry=()=>(adapter.storageKey?adapter.storageKey(scopePicker?.value||''):country)+(range()?':'+range():'');
 $('overseas').checked=!!config.includeOverseas;if(config.overseasLabel)$('overseas-option').querySelector('span').textContent=config.overseasLabel;
 const availableRecords=()=>firstLevelPool(adapter.records().filter(r=>(!config.excludeSpecial||!r.special)&&inRussiaQuizDistrict(r,range())),$('overseas').checked,config.exclude||[],config.level||1).filter(r=>!scopePicker||!scopePicker.value||r.parent===scopePicker.value||r.country===scopePicker.value||r.id.startsWith(scopePicker.value+'-'));
 const context=(records,quizType=type.value,total=records.length)=>({country,level:config.level||1,mode:quizType,scope:(scopePicker?.value||'')+(range()?'@'+range():''),scopeLabel:[config.scopes?.find(s=>s.id===scopePicker.value)?.label,range()].filter(Boolean).join(' · '),poolHash:quizPoolHash(records.map(r=>r.id)),total,fullRound:!range()&&total===records.length});
 function clock(){if(tracker)$('timer').textContent=quizTime(tracker.timer.elapsed);}
 function saveResult(){if(!tracker||!round)return;const done=naming?round.complete||revealed:round.results.length===round.questions.length;if(!done)return;const result=naming?nameScore(round):score(round);tracker.finish({correct:naming?result.found:result.correct,hints:naming?result.hints:targeted?(round.hinted?.size||0):0,reveals:naming&&revealed?result.total-result.found:naming?0:result.skipped,completed:naming?round.complete:true});clearInterval(clockTick);clock();}

 const preferences=read(storageCountry()).preferences||{};if(['find','name','identify'].includes(preferences.type))type.value=preferences.type;
 let keepColors=preferences.keepColors!==false;$('keep-colors').checked=$('keep-colors-live').checked=keepColors;
 
 for(const b of panel.querySelectorAll('button'))b.dataset.quizNav='';
 let tracker,clockTick,runOwner,runStorage,runScope,loadError;
 let active=false,starting=false,round,naming=false,targeted=false,pool=[],saved,review=null,labels=[],paints,solved=new Set(),shown=new Set(),wrong=new Set(),flashGreen=new Set(),flashRed=new Set(),flashTimer,revealed=false,overseas=false,returnPanel=null,insets;
 const fillLayers=()=>typeof adapter.fillLayers==='function'?adapter.fillLayers():adapter.fillLayers||[country+'-first-fill'];
 const mark=(r,state)=>adapter.mark?adapter.mark(r,state):map.setFeatureState({source:country+'-first',id:r.id},state);
 const clearLabels=()=>{for(const l of labels)l.remove();labels=[];};
 const name=r=>r?[r.en,r.answerDetail||(r.local&&r.local!==r.en?r.local:'')].filter(Boolean).join(' · '):'';
 const entry=r=>({feature:{properties:{adcode:r.id}},record:r}),find=id=>pool.find(r=>r.id===id);
 const target=()=>active&&targeted&&!round.complete&&!round.results[round.index]?round.questions[round.index].record:null;
 function colors(){
  const green=keepColors?new Set([...solved,...shown]):flashGreen,red=keepColors?new Set(wrong):flashRed;
  const result=!naming&&!targeted&&!round?.complete&&round?.results[round.index];
  // Review the two places now; retain only the missed answer's grade after Next.
  if(keepColors&&result?.status==='incorrect'){green.add(result.expected);red.delete(result.expected);green.delete(result.chosen);red.add(result.chosen);}
  return{green,red};
 }
 function preferencesSave(){const data=read(storageCountry());data.preferences={type:type.value,keepColors};write(storageCountry(),data);}
 function setup(){
  const records=adapter.records();$('overseas-option').hidden=!records.some(r=>r.level===(config.level||1)&&r.overseas);
  const available=availableRecords(),isName=type.value==='name';
  length.hidden=$('length-label').hidden=isName;
  $('count').replaceChildren();
  if(adapter.ready()){
   const unit=available.length===1?singular:plural;
   const label=unit==='Prefectures'?'prefectures':unit;
   $('count').append(available.length+' '+label,node('span',' available','sr-only'));
  }
  $('practice').hidden=!range();
  const data=read(storageCountry()),draft=data.draft;$('resume').hidden=!draft||(draft.mode||'name')!==type.value||draft.overseas!==$('overseas').checked||draft.scope!==(scopePicker?.value||'');
  const count=isName||length.value==='all'?available.length:Math.min(Number(length.value),available.length),best=available.length?quizRecords.best(context(available,type.value,count)):null;
  const summary=$('best');
  summary.replaceChildren();
  summary.hidden=!best;
  if(best){
   const stat=(label,value)=>{
    const item=node('span',label+' ');
    item.append(node('strong',value));
    summary.append(item);
   };
   stat('Best',best.bestCorrect+'/'+best.total);
   if(best.fastestMs!=null)stat('Fastest perfect',quizTime(best.fastestMs));
  }
  $('start').disabled=starting||!adapter.ready()||!available.length;
 }
 function open(options={}){if(active)return;if(options.mode&&['find','name','identify'].includes(options.mode))type.value=options.mode;let requestedScope=options.scope;
 if(rangePicker&&requestedScope!==undefined){const [difficulty,district='']=requestedScope.split('@');rangePicker.value=Object.hasOwn(russiaQuizDistricts,district)?district:'';requestedScope=difficulty;}
 if(scopePicker&&config.scopes.some(s=>s.id===requestedScope))scopePicker.value=requestedScope;returnPanel=adapter.returnPanelId||[...sidebar.querySelectorAll('.sidebar-scroll > section')].find(s=>s!==panel&&!s.hidden)?.id||returnPanel;for(const section of sidebar.querySelectorAll('.sidebar-scroll > section'))section.hidden=section!==panel;for(const b of tabs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===tab));panel.hidden=false;tab.setAttribute('aria-controls',panel.id);adapter.onOpen?.(scopePicker?.value);if(options.resume){const draft=read(storageCountry()).draft;if(draft){$('overseas').checked=!!draft.overseas;length.value=draft.questions?String(draft.questions.length):'all';if(!length.value)length.value='all';}}setup();window.AtlasSheet?.expand?.();if(options.resume){let tries=0;const attempt=()=>{if(active||panel.hidden)return;setup();if(adapter.ready()&&!$('resume').hidden){void start(true);return;}if(++tries<100)setTimeout(attempt,100);};queueMicrotask(attempt);}}
 function updateInsets(){const {green,red}=colors();insets?.update({records:pool,solved:green,review:review&&green.has(review.id)?review:null,wrong:red,missed:keepColors&&naming&&revealed?new Set(pool.filter(r=>!round.found.has(r.id)).map(r=>r.id)):null,target:target()?.id,canAnswer:active&&!naming&&!targeted&&!round.complete&&!round.results[round.index]&&!host.isMoving()});}
 function labelsUpdate(){updateInsets();clearLabels();if(!active||host.isMoving()||map.isMoving())return;const {green}=colors();labels=window.AtlasLabels.render(map,pool.filter(r=>green.has(r.id)||keepColors&&!naming&&!targeted&&wrong.has(r.id)||r.id===review?.id).map(r=>({...r,selected:r===review})),'korea-marker quiz-answer-label');}
 function paint(){if(!active)return;const {green,red}=colors(),specified=target();for(const r of pool)mark(r,{quizCorrect:green.has(r.id),quizWrong:!green.has(r.id)&&(red.has(r.id)||keepColors&&naming&&revealed&&!round.found.has(r.id)),quizTarget:specified?.id===r.id});for(const fill of fillLayers())if(map.getLayer(fill)){const mask=['in',['to-string',adapter.idExpression||['get',adapter.idProperty||'id']],['literal',pool.map(r=>String(r.id))]],base=paints?.find(p=>p.id===fill)?.filter;map.setFilter(fill,base?['all',base,mask]:mask);map.setPaintProperty(fill,'fill-color',['case',['boolean',['feature-state','quizCorrect'],false],'#548165',['boolean',['feature-state','quizWrong'],false],'#b44737',['boolean',['feature-state','quizTarget'],false],'#d4ad55','#e9e5dc']);map.setPaintProperty(fill,'fill-opacity',1);}const line=(typeof adapter.lineLayer==='function'?adapter.lineLayer():adapter.lineLayer)||country+'-first-lines';if(map.getLayer(line))map.setLayoutProperty(line,'visibility','visible');adapter.review(review||specified,{target:!!specified,wrong:review&&red.has(review.id)});labelsUpdate();}
 function flash(){clearTimeout(flashTimer);if(!keepColors)flashTimer=setTimeout(()=>{if(!active)return;flashGreen.clear();flashRed.clear();review=null;paint();},1000);}
 function setKeep(value){keepColors=value;$('keep-colors').checked=$('keep-colors-live').checked=value;preferencesSave();if(active){paint();flash();}}
 function store(){
  if(!round||!tracker)return;round.elapsed=tracker.timer.elapsed;const data=read(runStorage,runOwner),done=naming?round.complete||revealed:round.complete||round.results.length===round.questions.length;
  if(done){delete data.draft;delete data.savedQuiz;}else{data.draft={...(naming?serializeNameRound(round):mapRoundDraft(round,round.elapsed)),mode:naming?'name':targeted?'identify':'find',overseas,scope:runScope};data.savedQuiz={...context(pool,type.value,naming?pool.length:round.questions.length),savedAt:Date.now(),total:naming?pool.length:round.questions.length};}
  if(!write(runStorage,data,runOwner)){feedback('Browser storage is unavailable. Keep this tab open to retain progress.','notice');return false;}
  window.dispatchEvent(new Event('atlas-quiz-drafts-change'));return true;
 }
 async function start(resume=false){
  if(active||starting||host.isBusy()||host.isMoving()||!adapter.ready())return;const setupControls=[...$('setup').querySelectorAll('input,select')].map(el=>[el,el.disabled]);for(const [el]of setupControls)el.disabled=true;starting=true;$('start').setAttribute('aria-busy','true');setup();saved={adapter:adapter.capture(),home:document.getElementById('home').textContent,hint:document.getElementById('map-hint').textContent};
  try{try{await adapter.begin();}catch{
   if(!adapter.ready()||sidebar.hidden)return;
   await Promise.resolve(adapter.restore(saved.adapter)).catch(()=>{});
   for(const section of sidebar.querySelectorAll('.sidebar-scroll > section'))section.hidden=section!==panel;
   for(const button of tabs.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button===tab));
   panel.hidden=false;loadError??=node('p','Quiz map could not load. Try again.','quiz-note');loadError.setAttribute('role','status');$('setup').append(loadError);return;
  }if(!adapter.ready()||sidebar.hidden)return;loadError?.remove();loadError=undefined;overseas=$('overseas').checked;pool=availableRecords();naming=type.value==='name';targeted=type.value==='identify';round=naming?createNameRound(pool.map(quizNamePlace),resume?read(storageCountry()).draft:undefined):(resume?restoreMapRound(pool.map(entry),read(storageCountry()).draft):null)||createRound(pool.map(entry),length.value);runOwner=quizRecords.accountId;runStorage=storageCountry();runScope=scopePicker?.value||'';tracker=quizRecords.begin(context(pool,type.value,naming?pool.length:round.questions.length),round.elapsed||0);solved=new Set(naming?round.found:round.results.filter(r=>r.status==='correct').map(r=>r.expected));shown=new Set(naming?[]:round.results.filter(r=>r.status==='skipped').map(r=>r.expected));wrong=new Set(naming?[]:round.results.filter(r=>r.status==='incorrect').map(r=>r.expected));flashGreen=new Set();flashRed=new Set();review=null;revealed=false;insets=createQuizInsets(config.insets?.filter(id=>pool.some(r=>r.id===id)),choose);active=true;adapter.onActiveChange?.();adapter.hideLabels();host.setQuizActive(true);paints=fillLayers().filter(id=>map.getLayer(id)).map(id=>({id,color:getMapScene(map)?.basePaint(id,'fill-color')??map.getPaintProperty(id,'fill-color'),opacity:getMapScene(map)?.basePaint(id,'fill-opacity')??map.getPaintProperty(id,'fill-opacity')??1,filter:map.getFilter(id)}));sidebar.dataset.quiz='true';for(const b of tabs.querySelectorAll('button'))b.disabled=b!==tab;for(const s of sidebar.querySelectorAll('.sidebar-scroll > section'))s.hidden=s!==panel;panel.hidden=false;tab.setAttribute('aria-pressed','true');$('setup').hidden=true;$('round').hidden=false;$('feedback').hidden=true;$('feedback').setAttribute('aria-live','polite');$('review').replaceChildren();input.value='';document.getElementById('home').textContent='End quiz';document.getElementById('map-hint').textContent=naming?'Type place names':targeted?'Name the highlighted place':'Click the named place';paint();render();if(resume&&!naming&&round.results[round.index])resultFeedback(round.results[round.index]);else if(resume&&targeted&&round.hinted?.has(String(round.questions[round.index].record.id)))showIdentifyHint(false);store();await fit();if(!active)return;labelsUpdate();tracker.timer.start();clock();clearInterval(clockTick);clockTick=setInterval(clock,250);if(naming||targeted)input.focus({preventScroll:true});else $('question').focus({preventScroll:true});}finally{for(const [el,disabled]of setupControls)el.disabled=disabled;starting=false;$('start').removeAttribute('aria-busy');if(!active)setup();}
 }
 function allBounds(){const bs=pool.map(r=>r.bounds);return[[Math.min(...bs.map(b=>b[0][0])),Math.min(...bs.map(b=>b[0][1]))],[Math.max(...bs.map(b=>b[1][0])),Math.max(...bs.map(b=>b[1][1]))]];}
 async function fit(){if(insets&&!naming){await Promise.resolve();await window.AtlasSheet?.collapse();}if(adapter.fitScope)return adapter.fitScope({target:target()});const bounds=range()?districtBounds(pool,range()):config.bounds||allBounds(),span=Math.max(bounds[1][0]-bounds[0][0],bounds[1][1]-bounds[0][1]),maxZoom=config.bounds?(definition.home.maxZoom||8):span<.5?13:span<2?11:span<10?9:8;return host.fit(bounds,maxZoom,{manual:true});}
 function render(){
  saveResult();clock();
  const done=naming?round.complete||revealed:round.complete,s=naming?nameScore(round):score(round),result=!naming&&round.results[round.index],r=!naming&&round.questions[round.index].record;
  $('progress').textContent=naming?s.found+' / '+s.total+' named':done?'Round complete':'Question '+(round.index+1)+' / '+s.total;$('score').textContent=naming?s.unassisted+' without hints':s.correct+' correct';$('bar').style.width=(naming?s.found:s.answered)/s.total*100+'%';
  $('question').textContent=done?'Round complete':naming?'Name all '+plural:targeted&&!result?'Name the highlighted '+singular:r.en;
  const questionImage=!done&&!naming&&!targeted&&adapter.questionImage?.(r);for(const image of [$('question-image')]){image.hidden=!questionImage;if(questionImage){image.alt=r.en+' logo';if(image.getAttribute('src')!==questionImage)image.src=questionImage;}else image.removeAttribute('src');}
  $('local').textContent=!done&&!naming&&(!targeted||result)&&r.local!==r.en?[r.local||'',r.questionDetail||''].filter(Boolean).join(' — '):'';$('local').lang=r?.localLang||definition.lang;
  if(done&&!naming)$('instruction').replaceChildren(quizResultCounts(s));
  else $('instruction').textContent=done?s.found+' of '+s.total+' named, '+s.unassisted+' without hints':naming?(config.nameInstruction||'English and local names are accepted.'):targeted?(config.identifyInstruction||'Type the name of the highlighted '+singular+'.'):(config.findInstruction||'Click the named '+singular+' on the map.');
  $('form').hidden=done||(!naming&&!targeted)||targeted&&!!result;$('submit').textContent=targeted?'Submit':'Add';$('hint').hidden=done||(!naming&&!targeted)||(targeted&&!!result);$('reveal').hidden=done||(!naming&&!!result);$('reveal').textContent=naming?'Finish & show remaining':'Show answer';$('next').hidden=naming||done||!result;$('next').textContent=!naming&&round.index+1===round.questions.length?'See results':'Next question';$('view').hidden=naming||done||!result;$('end').textContent=!done?'Save & exit':'End quiz';$('discard').hidden=done;if(done)renderReview();if(naming)renderNamed(done);updateInsets();host.controls();
 }
 function answerName(record){return nameParts(node('span'),record?.en,record?.answerDetail||(record?.local!==record?.en?record?.local:''));}
 function renderReview(){const box=$('review');box.replaceChildren();if(naming)return;for(const r of round.results.filter(r=>r.status!=='correct')){const b=node('button');b.append(answerName(find(r.expected)));b.type='button';b.onclick=()=>view(find(r.expected));box.append(b);}}
 function renderNamed(done){const box=$('review');box.replaceChildren();for(const r of pool.filter(r=>done||round.found.has(r.id))){const b=node('button');b.append(answerName(r));if(round.found.has(r.id))b.append(document.createTextNode(' ✓'));b.type='button';b.onclick=()=>view(r);box.append(b);}}
 function feedback(content,status){const box=$('feedback');box.replaceChildren(content);box.dataset.status=status;box.hidden=false;}
 function showIdentifyHint(save=true){if(!targeted||round.complete||round.results[round.index])return;const record=round.questions[round.index].record,place=adapter.specifiedPlace?.(record)||quizNamePlace(record),first=[...String(place.en||'').trim()][0];if(!first)return;round.hinted??=new Set();round.hinted.add(String(record.id));feedback('Starts with '+first,'hint');if(save)store();input.focus({preventScroll:true});}
 function incorrectPlaces(chosen,expected){
  const content=document.createDocumentFragment();content.append(node('span','Incorrect. ','sr-only'));
  content.append(quizAnswerRow(chosen,{correct:false}),quizAnswerRow(expected));
  return content;
 }
 function resultFeedback(result){saveResult();review=find(result.expected);flashGreen.clear();flashRed.clear();if(result.status==='correct'){solved.add(review.id);wrong.delete(review.id);flashGreen.add(review.id);}else if(result.status==='incorrect'){wrong.add(review.id);if(targeted)flashRed.add(review.id);else{flashGreen.add(review.id);flashRed.add(result.chosen);}}else{shown.add(review.id);flashGreen.add(review.id);}feedback(result.status==='correct'?quizAnswerRow(review):result.status==='skipped'?quizAnswerRow(review,{shown:true}):incorrectPlaces(targeted?{en:result.typed}:find(result.chosen),review),result.status);paint();render();flash();store();$('next').focus({preventScroll:true});}
 function choose(id=null){if(!active||naming||targeted&&id!==null||host.isMoving())return;if(id!==null)id=adapter.resolveChoice?.(id,round.questions[round.index]?.record)||id;if(id!==null&&(solved.has(id)||shown.has(id)))return;const result=answer(round,id);if(result)resultFeedback(result);}
 async function next(){if(!active||naming||host.isMoving()||!advance(round))return;clearTimeout(flashTimer);flashGreen.clear();flashRed.clear();review=null;input.value='';$('feedback').hidden=true;paint();render();store();if(!round.complete){await fit();labelsUpdate();(targeted?input:$('question')).focus({preventScroll:true});}}
 // Phones: an opening or closing keyboard changes the strip of map above the sheet; the
 // highlighted place pans to its middle at the same zoom.
 addEventListener('atlas-keyboard',()=>{
  const r=target(),area=window.AtlasSheet?.mapArea?.();
  if(!r||!area||host.isMoving()||document.getElementById('zoom-lock')?.getAttribute('aria-pressed')==='true')return;
  const [[w,s],[e,n]]=r.bounds,height=map.getContainer().clientHeight;
  map.easeTo({center:r.center||[(w+e)/2,(s+n)/2],offset:[0,(area.top+height-area.bottom)/2-height/2],duration:window.AtlasSettings?.prefersReducedMotion?.()?0:350});
 });
 async function view(r){if(!active||!r||host.isMoving())return;review=r;flashGreen=new Set([r.id]);flashRed.clear();if(keepColors&&(targeted||!wrong.has(r.id)))shown.add(r.id);paint();flash();if(insets?.has(r.id)){await fit();insets.focus(r.id);}else await host.fit(r.bounds,11);}
 async function end({discard=false}={}){if(!active)return;if(host.isMoving()){if(!host.stopCamera)return;await host.stopCamera();if(!active)return;}if(discard){const data=read(runStorage,runOwner);delete data.draft;delete data.savedQuiz;if(!write(runStorage,data,runOwner)){feedback('Could not discard saved progress. Please try again.','notice');return;}window.dispatchEvent(new Event('atlas-quiz-drafts-change'));}if(!discard&&!store())return;tracker?.timer.stop();clearInterval(clockTick);clearTimeout(flashTimer);active=false;adapter.onActiveChange?.();insets?.remove();insets=undefined;clearLabels();document.getElementById('quiz-crosshair').hidden=true;for(const r of pool)mark(r,{quizCorrect:false,quizWrong:false,quizTarget:false});for(const p of paints)if(map.getLayer(p.id)){map.setPaintProperty(p.id,'fill-color',p.color);map.setPaintProperty(p.id,'fill-opacity',p.opacity);map.setFilter(p.id,p.filter||null);}adapter.review(null);host.setQuizActive(false);delete sidebar.dataset.quiz;for(const b of tabs.querySelectorAll('button'))b.disabled=false;document.getElementById('home').textContent=saved.home;document.getElementById('map-hint').textContent=saved.hint;await adapter.restore(saved.adapter);panel.hidden=true;tab.setAttribute('aria-pressed','false');if(returnPanel){for(const section of sidebar.querySelectorAll('.sidebar-scroll > section'))section.hidden=section.id!==returnPanel;for(const b of tabs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.getAttribute('aria-controls')===returnPanel));}$('setup').hidden=false;$('round').hidden=true;setup();}
 function picked(point){if(adapter.pick)return find(adapter.pick(point));const id=country+'-first-fill';if(!map.getLayer(id))return;const f=map.queryRenderedFeatures(point,{layers:[id]})[0];return f&&find(String(f.properties.id));}
 map.on('click',e=>{if(active&&!naming&&!targeted&&!host.isMoving()){const r=picked(e.point);if(r)choose(r.id);}});map.on('moveend',labelsUpdate);map.on('movestart',()=>{clearLabels();updateInsets();});
 map.getCanvas().addEventListener('keydown',e=>{if(active&&!naming&&!targeted&&e.key==='Enter'){e.preventDefault();const r=picked([map.getContainer().clientWidth/2,map.getContainer().clientHeight/2]);if(r)choose(r.id);}});
 tabs.addEventListener('click',event=>{const clicked=event.target.closest('button');if(!active&&clicked&&clicked!==tab){panel.hidden=true;tab.setAttribute('aria-pressed','false');}},true);
 map.getCanvas().addEventListener('focus',()=>{if(active)document.getElementById('quiz-crosshair').hidden=naming||targeted;});map.getCanvas().addEventListener('blur',()=>{if(active)document.getElementById('quiz-crosshair').hidden=true;});
 globalThis.addEventListener('pagehide',()=>{if(active)store();});
 quizRecords.subscribe(()=>{if(!active&&!starting&&!panel.hidden)setup();});
 if(adapter.attachTab!==false)tab.onclick=()=>open();type.onchange=()=>{preferencesSave();setup();};length.onchange=$('overseas').onchange=setup;$('keep-colors').onchange=()=>setKeep($('keep-colors').checked);$('keep-colors-live').onchange=()=>setKeep($('keep-colors-live').checked);$('start').onclick=()=>start();$('resume').onclick=()=>start(true);$('end').onclick=end;$('discard').onclick=()=>end({discard:true});$('next').onclick=next;$('view').onclick=()=>view(round.questions[round.index].record);$('reveal').onclick=()=>{if(!active||host.isMoving())return;if(naming){revealed=true;store();paint();render();}else choose();};$('hint').onclick=()=>{if(!active||host.isMoving())return;if(targeted){showIdentifyHint(true);return;}const h=nameHint(round);if(h){feedback('Starts with '+h.en,'hint');store();render();}};
 $('form').onsubmit=e=>{e.preventDefault();if(!active||round.complete||revealed||e.isComposing||host.isMoving())return;if(targeted){const result=answerSpecified(round,input.value,adapter.specifiedPlace?.(round.questions[round.index].record),pool.map(quizNamePlace));if(result?.status==='spelling'){feedback(spellingWarning(result.warnings),'spelling');store();input.focus({preventScroll:true});}else if(result)resultFeedback(result);return;}if(!naming)return;const r=submitName(round,input.value);if(r.status==='correct'){solved.add(r.place.code);flashGreen=new Set([r.place.code]);input.value='';feedback(quizAnswerRow(find(r.place.code)),'correct');paint();store();render();flash();}else{if(r.status==='spelling')store();feedback(r.status==='spelling'?'Close spelling. Try again.':r.status==='incorrect'?'Incorrect spelling. Try again.':r.status==='duplicate'?'Already named.':r.status==='ambiguous'?ambiguousNameMessage(r):'No match. Try its English or local name.',r.status);}input.focus({preventScroll:true});};
 return{get active(){return active;},get range(){return range();},get scope(){return scopePicker?.value||'';},open,end,fit,paint,labels:labelsUpdate,setup,panel};
}
