"use strict";
const storeKey='runwear-pwa-v2:'+new URL('.',location.href).pathname;
const $=id=>document.getElementById(id);
const escapeHTML=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ratingLabels={'comfortable':'Comfortable','assumed':'Assumed comfortable','slightly-cold':'Slightly cold','too-cold':'Too cold','slightly-warm':'Slightly warm','too-hot':'Too hot','mixed':'Mixed','unknown':'Unrated'};
const ratingWeights={comfortable:1.2,assumed:1,unknown:.85,'slightly-cold':.55,'slightly-warm':.55,mixed:.6,'too-cold':0,'too-hot':0};
const durationMid={'<30':25,'30-60':45,'60-120':90,'120+':150};
const skyValue={'Overcast':.12,'Cloudy':.30,'Partly Cloudy':.65,'Sunny':1,'Rain':null,'Snow':null};
const skyLabel={'Overcast':'Heavy overcast','Cloudy':'Bright overcast','Partly Cloudy':'Partly cloudy','Sunny':'Sunny','Rain':'Sun unknown','Snow':'Sun unknown'};
const timeValue={'Night':0,'Dawn/Dusk':.25,'Daytime':1};
const precipitation=r=>r.precip??(['Rain','Snow'].includes(r.sky)?r.sky:'None');
const wet=r=>precipitation(r)!=='None';
const displayWeather=r=>[skyLabel[r.sky],precipitation(r)==='None'?'':precipitation(r)].filter(Boolean).join(' · ');
const solar=r=>r.light==='Night'?0:skyValue[r.sky]===null?null:skyValue[r.sky]*timeValue[r.light];
// Yes/No is the only glove feedback used for recommendations.
function normalizeGloves(value){
 if(value===true)return 'Yes';
 if(value===false)return 'No';
 if(value==null)return 'Not recorded';
 if(typeof value!=='string')return null;
 const v=value.trim().toLowerCase();
 if(v==='yes')return 'Yes';
 if(v==='no')return 'No';
 if(v===''||v==='not recorded'||v==='unknown')return 'Not recorded';
 return null;
}
// Discard retired fields from older backups while keeping the actual Yes/No value.
function migrate(r){
 const {handComfort,gloveComfort,glovePreference,...record}=r;
 return {...record,gloves:normalizeGloves(r.gloves),precip:precipitation(r)};
}
const numberOrNull=x=>x===''?null:Number(x);
const bucket=n=>n<30?'<30':n<=60?'30-60':n<=120?'60-120':'120+';
const numericDuration=r=>Number.isFinite(r.minutes)?r.minutes:durationMid[r.duration];
function validRun(r){return r && typeof r.id==='string' && r.id.length>0 && Number.isFinite(r.temp) && r.temp>=-70 && r.temp<=140 && Number.isFinite(r.wind)&&r.wind>=0&&r.wind<=100&&(r.gust===null||(Number.isFinite(r.gust)&&r.gust>=0&&r.gust<=150))&&(r.humidity===null||(Number.isFinite(r.humidity)&&r.humidity>=0&&r.humidity<=100))&&Object.hasOwn(skyValue,r.sky)&&Object.hasOwn(timeValue,r.light)&&Object.hasOwn(durationMid,r.duration)&&['Easy','Workout'].includes(r.intensity)&&['top','bottom','layer'].every(k=>typeof r[k]==='string'&&r[k].trim().length>0)&&typeof r.headband==='boolean'&&Object.hasOwn(ratingWeights,r.rating)&&normalizeGloves(r.gloves)!==null&&(!Object.hasOwn(r,'precip')||['None','Rain','Snow'].includes(r.precip))&&typeof r.note==='string';}
let runs=[],storageWarning='';
try{const stored=localStorage.getItem(storeKey);if(stored){const parsed=JSON.parse(stored);if(Array.isArray(parsed)&&parsed.every(validRun)&&new Set(parsed.map(r=>r.id)).size===parsed.length){runs=parsed.map(migrate);const cleaned=JSON.stringify(runs);if(cleaned!==JSON.stringify(parsed))localStorage.setItem(storeKey,cleaned);}else storageWarning='Saved data could not be loaded. Restore your private JSON backup.';}}catch(e){storageWarning='Browser storage is unavailable. Export a backup to keep changes.';}
function save(){try{localStorage.setItem(storeKey,JSON.stringify(runs));storageWarning='Saved on this device.';}catch(e){storageWarning='Browser storage is unavailable. Export a JSON backup before closing this page.';}updateCounts();$('storageStatus').textContent=storageWarning;}
function updateCounts(){$('count').textContent=runs.length+' logged runs';$('countHistory').textContent=runs.length+' logged runs';}
function conditions(){return {temp:Number($('temp').value),wind:Number($('wind').value),gust:numberOrNull($('gust').value),humidity:numberOrNull($('humidity').value),sky:$('sky').value,precip:$('precip').value,light:$('light').value,minutes:Number($('duration').value),duration:bucket(Number($('duration').value)),intensity:$('intensity').value};}
// Heat-transfer-informed proxies; these are tunable similarity weights, not physical units.
const weights={temp:1,wind:2.8,gust:.10,sun:4,humidity:1.2,intensity:4,duration:2,rain:6,snow:4.5,rainSnow:4};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const vaporPressure=r=>{const c=(r.temp-32)*5/9;return r.humidity===null?null:r.humidity/100*.6108*Math.exp(17.27*c/(c+237.3));};
const windProxy=r=> (Math.sqrt(8+r.wind)-Math.sqrt(8))*clamp((90-r.temp)/50,.25,1.6)*(precipitation(r)==='Rain'?1.25:1);
function scoreParts(r,q){
 const a=precipitation(r),b=precipitation(q);
 const sr=solar(r),sq=solar(q),vr=vaporPressure(r),vq=vaporPressure(q);
 return {
  Temperature:weights.temp*Math.abs(r.temp-q.temp),
  Wind:weights.wind*Math.abs(windProxy(r)-windProxy(q)),
  Gusts:r.gust===null||q.gust===null?0:weights.gust*Math.abs(Math.max(0,r.gust-r.wind)-Math.max(0,q.gust-q.wind)),
  Sun:sr===null||sq===null?0:weights.sun*Math.abs(sr-sq),
  Precipitation:a===b?0:a==='None'||b==='None'?(a==='Rain'||b==='Rain'?weights.rain:weights.snow):weights.rainSnow,
  Humidity:vr===null||vq===null?0:weights.humidity*Math.abs(vr-vq),
  Intensity:r.intensity===q.intensity?0:weights.intensity,
  Duration:weights.duration*Math.abs(Math.log(numericDuration(r)/numericDuration(q)))
 };
}
const distance=(r,q)=>Object.values(scoreParts(r,q)).reduce((a,b)=>a+b,0);
function handDistance(r,q){const p=scoreParts(r,q);return p.Temperature+1.25*p.Wind+p.Gusts+.7*p.Sun+p.Precipitation+.15*p.Humidity+.4*p.Intensity+.35*p.Duration;}
function handVote(r){
 if(r.gloves!=='Yes'&&r.gloves!=='No')return null;
 return {wear:r.gloves==='Yes'?1:0,weight:1};
}
function recommendGloves(q,records=runs){
 const all=records.map(r=>({r,d:handDistance(r,q),v:handVote(r)})).filter(x=>x.v).sort((a,b)=>a.d-b.d);
 const near=all.filter(x=>x.d<=13).slice(0,5);
 let total=0,wear=0;
 for(const n of near){const w=n.v.weight*Math.exp(-n.d/5);total+=w;wear+=w*n.v.wear;}
 const vote=total?wear/total:null;
 const consistent=near.filter(x=>x.d<=8&&((vote>=.5&&x.v.wear===1)||(vote<.5&&x.v.wear===0))).length>=2;
 const evidenceSummary=near.length?near.length+' nearby hand-specific '+(near.length===1?'record':'records')+'.':'No close hand-specific records.';
 // Outside the glove evidence, offer a conservative removable-layer default.
 const min=all.length?Math.min(...all.map(x=>x.r.temp)):40;
 const coldDefault=q.temp<min||q.temp<=40||wet(q)&&q.temp<50;
 let value,decision;
 if(vote!==null&&vote>=.65){value='Yes';decision='Yes';}
 else if(vote!==null&&vote<=.35){value='No';decision='No';}
 else if(vote!==null){value='Yes · bring along';decision='Yes';}
 else {value=coldDefault?'Yes · bring along':'Optional';decision=coldDefault?'Yes':'Not recorded';}
 if(vote===null&&coldDefault) value='Yes · bring along';
 return {value,decision,near,vote,summary:evidenceSummary+' '+(consistent?'Similar examples agree.':'Limited hand evidence; removable gloves are an easy backup.')+(vote===null?' This is a cautious default, not a learned recommendation.':'')};
}
function outfitKey(r){return JSON.stringify([r.top,r.bottom,r.layer,r.headband])}
function recommend(q,records=runs){
 const ranked=records.map(r=>({r,d:distance(r,q)})).sort((a,b)=>a.d-b.d);
 if(!ranked.length)return null;
 const nearest=ranked[0].d;
 const near=ranked.filter(x=>x.d<=Math.max(18,nearest+5)).slice(0,8);
 const groups=new Map();
 for(const n of near){
   const w=ratingWeights[n.r.rating]*Math.exp(-n.d/6);
   if(!w)continue;
   const k=outfitKey(n.r);const item=groups.get(k)??{weight:0,closest:n,matches:[]};item.weight+=w;item.matches.push(n);groups.set(k,item);
 }
 const grouped=[...groups.values()].sort((a,b)=>b.weight-a.weight||a.closest.d-b.closest.d);
 const best=grouped[0]??null;
 const ref=best?best.closest:ranked[0];
 const supporting=best?best.matches:[ref];
 const rangeMin=Math.min(...records.map(r=>r.temp)),rangeMax=Math.max(...records.map(r=>r.temp));
 const outside=q.temp<rangeMin||q.temp>rangeMax;
 const weatherSparse=wet(q)?records.filter(r=>precipitation(r)===precipitation(q)).length<3:records.filter(r=>!wet(r)&&(q.light==='Night'||r.sky===q.sky)).length<3;
 const supportWeight=best?best.weight/(grouped.reduce((sum,g)=>sum+g.weight,0)||1):0;
 const closeCompatible=near.filter(x=>x.d<=10&&x.r.intensity===q.intensity&&(!wet(q)||precipitation(x.r)===precipitation(q))&&ratingWeights[x.r.rating]>=.85).length;
 const strength=outside||!best||ref.d>14||weatherSparse||closeCompatible===0||(wet(q)&&precipitation(ref.r)!==precipitation(q))?'Limited match':ref.d<=7&&supporting.length>=2&&closeCompatible>=2&&supportWeight>=.35?'Strong match':'Moderate match';
 return {r:ref.r,d:ref.d,near,supporting,rangeMin,rangeMax,outside,weatherSparse,strength,best,closeCompatible,supportWeight};
}
const fmt=r=>r.temp+'°F · '+displayWeather(r)+' · '+r.wind+' mph wind · '+(r.gust!==null?r.gust+' mph gusts · ':'')+r.light+' · '+r.intensity;
const gloveDisplay=r=>r.gloves;
const gloveEvidence=r=>gloveDisplay(r)+(r.gloveSource==='Original note'?' · from note':'');
let latest=null,latestQuery=null,editing=null,initialGloveChoice='';
function matchHTML(n,chosen){let r=n.r;const ratingClass=['too-cold','too-hot','slightly-cold','slightly-warm','mixed'].includes(r.rating)?'warn':r.rating==='unknown'?'unknown':'';return '<article class="match '+(outfitKey(r)===outfitKey(chosen)?'selected':'')+'"><div><div class="temp">'+escapeHTML(r.temp)+'°</div><div class="meta">'+escapeHTML(displayWeather(r))+'</div><div class="meta">'+n.d.toFixed(1)+' distance</div></div><div><strong>'+escapeHTML(r.top+' · '+r.bottom)+'</strong><div class="meta">'+escapeHTML((r.layer==='None'?'No extra layer':r.layer)+' · '+(r.headband?'Headband':'No headband')+' · '+r.intensity+' · '+r.duration+' min')+'</div><div class="meta">'+escapeHTML(r.wind+' mph wind · '+r.light+(r.sourceRow?' · Excel row '+r.sourceRow:''))+'</div><div class="meta">'+escapeHTML('Gloves: '+gloveEvidence(r))+'</div><details class="score-detail"><summary>Distance breakdown</summary>'+Object.entries(scoreParts(r,latestQuery)).sort((a,b)=>b[1]-a[1]).map(([k,v])=>escapeHTML(k)+' '+v.toFixed(1)).join(' · ')+'</details>'+(r.note?'<div class="note">“'+escapeHTML(r.note)+'”</div>':'')+'</div><div class="rating '+ratingClass+'">'+escapeHTML(ratingLabels[r.rating])+'</div></article>'}
function renderEmptyPlan(){
 latest=null;latestQuery=null;
 $('recConditions').textContent='';
 $('recBody').innerHTML=runs.length
  ?'<p class="rec-note">Enter the temperature, wind and duration, then tap Find my outfit.</p>'
  :'<p class="rec-note">Import your private Runwear history to get personalized outfit recommendations, or enter your run conditions to start logging from scratch.</p><div class="empty-actions"><button class="primary" id="firstImport" type="button">Import run history</button><button class="secondary" id="firstRun" type="button">Log a first run</button></div><p id="importStatus" class="status" role="status"></p>';
 if(!runs.length){
  $('firstImport').onclick=()=>$('fileInput').click();
  $('firstRun').onclick=()=>openEditor(null);
  $('importStatus').textContent=storageWarning;
 }
 $('matches').textContent=runs.length?'Find your outfit to see similar runs.':'No history yet.';
}
function renderPlan(){
 if(!$('conditions').checkValidity()){renderEmptyPlan();return;}
 let q=conditions(); if(q.gust!==null&&q.gust<q.wind){renderEmptyPlan();$('weatherError').textContent='Gusts should be at least as high as sustained wind.';return;} $('weatherError').textContent='';
 latestQuery=q;latest=recommend(q);
 $('recConditions').textContent=q.temp+'°F · '+displayWeather(q)+' · '+q.intensity.toLowerCase()+' run · '+q.minutes+' min';
 if(!latest){
 $('recBody').innerHTML='<p class="rec-note">Import your private Runwear history to get personalized outfit recommendations, or start logging from scratch.</p><div class="empty-actions"><button class="primary" id="firstImport" type="button">Import run history</button><button class="secondary" id="firstRun" type="button">Log a first run</button></div><p id="importStatus" class="status" role="status"></p>';
 $('firstImport').onclick=()=>$('fileInput').click();
 $('firstRun').onclick=()=>openEditor(null);
 $('importStatus').textContent=storageWarning;
 $('matches').textContent='No history yet.';return;
 }
 let {r,strength,outside,weatherSparse,best,supporting,d}=latest;
 let explanation=best?'Chosen from '+supporting.length+' of the '+latest.near.length+' nearby '+(latest.near.length===1?'run':'runs')+'; the closest run wearing this outfit scored '+d.toFixed(1)+'.':'No nearby run with usable comfort feedback; showing the closest outfit only, not an endorsed recommendation.';
 if(outside)explanation+=' '+q.temp+'°F is outside your recorded '+latest.rangeMin+'–'+latest.rangeMax+'°F range.';
 if(weatherSparse)explanation+=' You have fewer than three comparable sky or precipitation records.';
 if(wet(q)&&precipitation(r)!==precipitation(q))explanation+=' The selected example was not in '+precipitation(q).toLowerCase()+'; consider wet-weather conditions separately.';
 const hand=recommendGloves(q);
 const pieces=[['Top',r.top],['Bottom',r.bottom],['Extra layer',r.layer==='None'?'None':r.layer],['Headband',r.headband?'Yes':'No']];
 pieces.push(['Gloves',hand.value]);
 $('recBody').innerHTML='<div class="confidence '+(strength==='Limited match'?'low':'')+'">'+escapeHTML(strength)+'</div><div class="outfit">'+pieces.map(([label,value])=>'<div class="piece"><span>'+escapeHTML(label)+'</span><strong>'+escapeHTML(value)+'</strong></div>').join('')+'</div><p class="rec-note">'+escapeHTML(explanation)+'</p><p class="rec-note hand-note"><b>Gloves:</b> '+escapeHTML(hand.summary)+'</p>'+(hand.near.length?'<details class="score-detail"><summary>Glove evidence</summary>'+hand.near.map(n=>'<div class="hand-example">'+escapeHTML(n.r.temp+'°F · '+displayWeather(n.r)+' · '+n.r.wind+' mph · '+gloveEvidence(n.r)+(n.r.note?' — '+n.r.note:''))+'</div>').join('')+'</details>':'')+'<button class="primary" id="logRecommended" type="button">Log this run</button>';
 $('logRecommended').addEventListener('click',()=>openEditor(null));
 const sameWeather=wet(q)?runs.filter(x=>precipitation(x)===precipitation(q)).map(x=>({r:x,d:distance(x,q)})).sort((a,b)=>a.d-b.d)[0]:null;
 $('matches').innerHTML=latest.near.map(n=>matchHTML(n,r)).join('')+(sameWeather&&!latest.near.some(n=>n.r.id===sameWeather.r.id)?'<div class="meta muted">Closest '+escapeHTML(precipitation(q).toLowerCase())+' reference (outside voting group)</div>'+matchHTML(sameWeather,r):'');
}
function selectView(name){const isPlan=name==='plan';$('plan').hidden=!isPlan;$('history').hidden=isPlan;$('planTab').classList.toggle('active',isPlan);$('historyTab').classList.toggle('active',!isPlan);if(!isPlan)renderHistory();}
function renderHistory(){
 const query=$('search').value.trim().toLowerCase(),f=$('filter').value;
 const visible=[...runs].reverse().filter(r=>(f==='all'||r.rating===f)&&(!query||[r.temp,displayWeather(r),gloveDisplay(r),r.top,r.bottom,r.layer,r.note,r.intensity,r.duration,ratingLabels[r.rating]].join(' ').toLowerCase().includes(query)));
 $('rows').innerHTML=visible.map(r=>'<tr><td>'+escapeHTML(r.date||('Excel row '+r.sourceRow))+'</td><td><b>'+r.temp+'°F</b> · '+escapeHTML(displayWeather(r))+'<br><span class="muted">'+escapeHTML(r.wind+' mph · '+r.intensity+' · '+r.duration+' min')+'</span></td><td>'+escapeHTML(r.top)+'</td><td>'+escapeHTML(r.bottom)+'</td><td>'+escapeHTML(r.layer)+'</td><td>'+(r.headband?'Yes':'No')+'</td><td>'+escapeHTML(gloveDisplay(r))+'</td><td>'+escapeHTML(ratingLabels[r.rating])+'</td><td class="note-cell">'+escapeHTML(r.note)+'</td><td><button class="link-button edit-run" type="button" data-id="'+escapeHTML(r.id)+'">Edit</button></td></tr>').join('')||'<tr><td colspan="10">No matching runs.</td></tr>';
 $('rowCount').textContent='Showing '+visible.length+' of '+runs.length+' runs.';$('storageStatus').textContent=storageWarning;
}
// Wardrobe choices come from local run history, not the public app code.
const garmentFields=[['Top','top'],['Bottom','bottom'],['Layer','layer']];
function makeOption(value,label=value){const o=document.createElement('option');o.value=value;o.textContent=label;return o;}
function syncCustomGarment(name){
 const select=$('edit'+name),input=$('custom'+name);
 const custom=select.selectedOptions[0]?.dataset.custom==='true';
 input.hidden=!custom;input.disabled=!custom;input.required=custom;
 if(!custom)input.value='';
}
function garmentOptions(name,values,current){
 const select=$('edit'+name),input=$('custom'+name);
 const items=[...new Set([...values,current].filter(v=>typeof v==='string'&&v.trim()))].sort((a,b)=>a.localeCompare(b));
 if(name==='Layer'&&items.includes('None')){items.splice(items.indexOf('None'),1);items.unshift('None');}
 const placeholder=makeOption('','Choose an option');placeholder.disabled=true;
 // Choose a special value that cannot collide with an existing garment.
 let customValue='__new__';while(items.includes(customValue))customValue+='_';
 const add=makeOption(customValue,'Add new…');add.dataset.custom='true';
 select.replaceChildren(placeholder,...items.map(v=>makeOption(v)),add);
 select.value=current||'';
 input.value='';syncCustomGarment(name);
}
function garmentValue(name){
 const select=$('edit'+name);
 return (select.selectedOptions[0]?.dataset.custom==='true'?$('custom'+name).value:select.value).trim();
}
for(const [name] of garmentFields){
 $('edit'+name).addEventListener('change',()=>{
  syncCustomGarment(name);
  if(!$('custom'+name).hidden)$('custom'+name).focus();
 });
}
// Retain historical mixed ratings without offering them on new runs.
function setComfort(id,value){
 const select=$(id);
 select.querySelectorAll('[data-historical]').forEach(o=>o.remove());
 if(value==='mixed'){
  const old=makeOption('mixed','Mixed (historical entry)');old.dataset.historical='true';select.append(old);
 }
 select.value=value;
}
function setGloveChoice(run){
 const select=$('editGloves');
 select.querySelectorAll('[data-historical]').forEach(o=>o.remove());
 initialGloveChoice=run?gloveDisplay(run):'';
 if(initialGloveChoice==='Not recorded'){
  const old=makeOption('Not recorded','Not recorded (historical entry)');old.dataset.historical='true';select.append(old);
 }
 select.value=initialGloveChoice;
}
function dateToday(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function openEditor(run){
 if(!run){if(!$('conditions').checkValidity()){selectView('plan');$('conditions').reportValidity();return;}renderPlan();if($('weatherError').textContent){selectView('plan');return;}}
 const r=run??{...latestQuery,top:latest?.r.top??'',bottom:latest?.r.bottom??'',layer:latest?.r.layer??'None',headband:latest?.r.headband??false,gloves:'Not recorded',rating:'',note:'',date:dateToday()};
 editing={...r};$('editorTitle').textContent=run?'Edit logged run':'Log this run';
 $('editorConditions').textContent=fmt(r)+' · '+(r.minutes??r.duration)+' min';
 for(const [name,key] of garmentFields)garmentOptions(name,runs.map(x=>x[key]).concat(key==='layer'?['None']:[]),r[key]);
 $('editHeadband').value=String(r.headband);setGloveChoice(run);setComfort('editRating',r.rating);$('editNote').value=r.note;$('logDialog').showModal();
}
$('editorForm').addEventListener('submit',e=>{e.preventDefault();let r={...editing,top:garmentValue('Top'),bottom:garmentValue('Bottom'),layer:garmentValue('Layer'),headband:$('editHeadband').value==='true',rating:$('editRating').value,note:$('editNote').value.trim(),ratingSource:'user reported'};
 const choice=$('editGloves').value;
 if(!r.id||choice!==initialGloveChoice){
  if(!['Yes','No'].includes(choice)){alert('Please choose Yes or No for gloves.');return;}
  // The new yes/no question records what to wear next time, not separate hand comfort.
  r.gloves=choice;r.gloveSource='User reported';
 }
 if(!r.id)r.id=globalThis.crypto?.randomUUID?.()??('run-'+Date.now()+'-'+Math.random());if(!validRun(r)){alert('Please enter valid outfit and comfort details.');return;}let index=runs.findIndex(x=>x.id===r.id);if(index<0)runs.push(r);else runs[index]=r;save();$('logDialog').close();renderPlan();selectView('history');});
function download(content,name,type){let url=URL.createObjectURL(new Blob([content],{type}));let a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const csvCell=x=>'"'+String(x??'').replaceAll('"','""')+'"';
$('exportJSON').onclick=async()=>{
 const content=JSON.stringify({version:2,runs},null,2),name='runwear-backup-'+dateToday()+'.json',type='application/json';
 if(navigator.share && navigator.canShare && typeof File==='function'){
   const file=new File([content],name,{type});
   if(navigator.canShare({files:[file]})){
     try{await navigator.share({files:[file]});return;}catch(e){if(e.name==='AbortError')return;}
   }
 }
 download(content,name,type);
};
$('exportCSV').onclick=()=>{const keys=['id','sourceRow','date','temp','feels','wind','gust','sky','precip','humidity','light','duration','minutes','intensity','top','bottom','layer','headband','gloves','gloveSource','rating','ratingSource','note'];download([keys.join(','),...runs.map(r=>keys.map(k=>csvCell(r[k])).join(','))].join('\r\n'),'runwear-log.csv','text/csv;charset=utf-8')};
$('importJSON').onclick=()=>$('fileInput').click();
$('fileInput').onchange=async()=>{let file=$('fileInput').files[0];if(!file)return;try{let data=JSON.parse(await file.text());if(![1,2].includes(data.version)||!Array.isArray(data.runs)||!data.runs.length||!data.runs.every(validRun)||new Set(data.runs.map(r=>r.id)).size!==data.runs.length)throw Error('Invalid Runwear backup');if(!runs.length||confirm('Replace the current run history with '+data.runs.length+' records from this backup?')){runs=data.runs.map(migrate);save();renderHistory();renderPlan();}}catch(e){const message='Could not import this file: '+e.message;$('storageStatus').textContent=message;if($('importStatus'))$('importStatus').textContent=message;}finally{$('fileInput').value='';}};
$('conditions').addEventListener('input',()=>{$('weatherError').textContent='';if(latestQuery)renderEmptyPlan();});
$('conditions').addEventListener('submit',e=>{e.preventDefault();renderPlan()});$('planTab').onclick=()=>selectView('plan');$('historyTab').onclick=()=>selectView('history');
$('newRun').onclick=()=>openEditor(null);$('closeDialog').onclick=()=> $('logDialog').close();$('cancelEditor').onclick=()=> $('logDialog').close();$('search').oninput=renderHistory;$('filter').onchange=renderHistory;
$('rows').addEventListener('click',e=>{let id=e.target.closest('[data-id]')?.dataset.id;if(id){let r=runs.find(x=>x.id===id);if(r)openEditor(r)}});
updateCounts();renderPlan();

if('serviceWorker' in navigator && location.protocol!=='file:'){
 navigator.serviceWorker.register('./sw.js')
 .then(()=>navigator.serviceWorker.ready)
 .then(()=>{$('offlineStatus').textContent=' App cached for offline use.';})
 .catch(()=>{$('offlineStatus').textContent=' Offline setup unavailable; use an internet connection.';});
}
