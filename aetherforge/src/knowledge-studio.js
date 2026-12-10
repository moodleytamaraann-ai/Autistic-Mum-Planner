const $=id=>document.getElementById(id);
const KKEY='af-knowledge-index-v08', SKEY='af-script-index-v08';
const read=(k)=>{try{return JSON.parse(localStorage.getItem(k)||'[]')}catch{return []}};
let knowledge=read(KKEY),scripts=read(SKEY),currentSource='';
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const slug=s=>String(s||'entity').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const download=(name,data,type='application/json')=>{const blob=new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)};
function save(){localStorage.setItem(KKEY,JSON.stringify(knowledge));localStorage.setItem(SKEY,JSON.stringify(scripts))}
function val(id){return $(id)?.value??''}
function num(id){return clamp((+val(id)||0)/100)}
function render(){
 const q=val('knowledgeSearch').toLowerCase();
 const filtered=knowledge.filter(r=>[r.entity,r.stimulus,r.context,r.response].join(' ').toLowerCase().includes(q));
 $('knowledgeCount').textContent=knowledge.length+' records';
 $('knowledgeRecords').innerHTML=filtered.map(r=>`<div class="record"><strong>${safe(r.entity)} → ${safe(r.stimulus)}</strong><div>${safe(r.response)} · threat ${Math.round(r.threat*100)}% · familiarity ${Math.round(r.familiarity*100)}%</div><div class="meta">${safe(r.confidence)} · ${safe(r.context||'No context specified')} · ${new Date(r.created).toLocaleString()}</div><div class="meta">ID ${safe(r.id)}</div><button class="btn warn" data-delete-k="${safe(r.id)}">Remove record</button></div>`).join('')||'<div class="tiny">No matching knowledge records.</div>';
 document.querySelectorAll('[data-delete-k]').forEach(b=>b.onclick=()=>{knowledge=knowledge.filter(r=>r.id!==b.dataset.deleteK);save();render()});
 const entities=[...new Set(knowledge.map(r=>r.entity))],stimuli=[...new Set(knowledge.map(r=>r.stimulus))];
 $('threatMatrix').innerHTML=knowledge.length?`<table><thead><tr><th>Entity</th>${stimuli.map(x=>`<th>${safe(x)}</th>`).join('')}</tr></thead><tbody>${entities.map(e=>`<tr><th>${safe(e)}</th>${stimuli.map(st=>{const r=knowledge.find(x=>x.entity===e&&x.stimulus===st);return `<td>${r?`${Math.round(r.threat*100)}% · ${safe(r.response)}`:'—'}</td>`}).join('')}</tr>`).join('')}</tbody></table>`:'Add knowledge records to build the matrix.';
 renderScripts();
}
function renderScripts(){
 $('scriptIndex').innerHTML=scripts.map(x=>`<div class="sg-item"><span>${safe(x.name)}</span><button class="btn" data-load-script="${safe(x.id)}">Load</button></div>`).join('')||'<div class="tiny">No generated scripts yet.</div>';
 document.querySelectorAll('[data-load-script]').forEach(b=>b.onclick=()=>{const x=scripts.find(s=>s.id===b.dataset.loadScript);if(x){currentSource=x.source;$('scriptPreview').textContent=currentSource;$('forgeStatus').textContent='Loaded indexed script '+x.id}});
}
function clearForm(){['kEntity','kStimulus','kContext','kEvidence'].forEach(id=>$(id).value='')}
$('saveKnowledge').onclick=()=>{
 const entity=val('kEntity').trim(),stimulus=val('kStimulus').trim();if(!entity||!stimulus){$('knowledgeCount').textContent='Entity and stimulus are required';return}
 const rec={id:'kn-'+Date.now().toString(36),entity,stimulus,threat:num('kThreat'),familiarity:num('kFamiliar'),vulnerability:num('kVuln'),interest:num('kInterest'),response:val('kResponse'),context:val('kContext').trim(),evidence:val('kEvidence').trim(),confidence:val('kConfidence'),created:new Date().toISOString(),schema:'af-entity-knowledge-v1'};
 knowledge.push(rec);save();render();$('forgeStatus').textContent='Knowledge record added to local index.';clearForm();
};
$('clearKnowledgeForm').onclick=clearForm;
$('knowledgeSearch').oninput=render;
$('knowledgeExport').onclick=()=>download('aetherforge-knowledge-index.json',JSON.stringify({schema:'aetherforge-knowledge-export-v1',exported:new Date().toISOString(),records:knowledge},null,2));
['kThreat','kFamiliar','kVuln','kInterest'].forEach(id=>{$(id).oninput=()=>$(id+'O').textContent=$(id).value+'%'});
function scopedRecords(){const entity=val('scriptEntity').trim().toLowerCase();return knowledge.filter(r=>r.entity.toLowerCase()===entity&&(val('knowledgeScope')!=='supported'||['supported','observed'].includes(r.confidence)))}
function coverage(){
 const rows=scopedRecords();const missing=[];
 if(!rows.length)missing.push('No knowledge records for this entity.');
 if(!rows.some(r=>r.confidence==='supported'||r.confidence==='observed'))missing.push('No observed or supported records; current coverage is hypothesis-only.');
 const responses=[...new Set(rows.map(r=>r.response))];
 $('coverageReport').innerHTML=`${rows.length} matching knowledge record${rows.length===1?'':'s'} · responses: ${responses.map(safe).join(', ')||'none'}`;
 $('forgeStatus').textContent=missing.length?'Coverage warning: '+missing.join(' '):'Coverage check passed for basic response representation; not a biological completeness claim.';
 return rows;
}
$('validateScript').onclick=coverage;
function buildSource(rows){
 const payload=JSON.stringify(rows.map(({id,entity,stimulus,threat,familiarity,vulnerability,interest,response,context,confidence,evidence})=>({id,entity,stimulus,threat,familiarity,vulnerability,interest,response,context,confidence,evidence})),null,2);
 const model=val('cognitionModel'),name=val('scriptName').trim()||'Entity profile';
 return `/**\n * AetherForge generated cognition profile\n * Name: ${name}\n * Model: ${model}\n * Knowledge records: ${rows.length}\n * Generated: ${new Date().toISOString()}\n * Source: local Knowledge Layer index; review assumptions before runtime use.\n */\nexport const knowledge = ${payload};\nconst clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));\nexport function evaluateStimulus({stimulus, contextRisk=0, caution=0.5, familiarityOverride=null}={}) {\n const matches=knowledge.filter(k=>k.stimulus.toLowerCase()===String(stimulus||'').toLowerCase());\n if(!matches.length) return {known:false, risk:null, response:'observe', reason:'No indexed knowledge for this stimulus'};\n const k=matches[matches.length-1];\n const familiarity=familiarityOverride===null?k.familiarity:clamp(familiarityOverride);\n // Authored starting heuristic, not a universal biological law.\n const risk=clamp((k.threat*0.45+k.vulnerability*0.25+clamp(contextRisk)*0.20+clamp(caution)*0.10)*(1-familiarity*0.35));\n let response=k.response;\n ${model==='rule'?"if(risk>0.72) response='retreat'; else if(risk>0.42) response='monitor';":model==='hybrid'?"if(risk>0.78) response='retreat'; else if(risk>0.48 && response==='approach') response='monitor';":""}\n return {known:true, risk, response, stimulus:k.stimulus, confidence:k.confidence, knowledgeId:k.id, context:k.context};\n}\nexport const profileMetadata = ${JSON.stringify({name,entity:val('scriptEntity'),model,knowledgeCount:rows.length,generatedAt:new Date().toISOString(),schema:'aetherforge-cognition-profile-v1'},null,2)};\n`;
}
$('generateScript').onclick=()=>{
 const rows=coverage();if(!rows.length){$('scriptPreview').textContent='// No matching knowledge. Add records in Knowledge Layer first.';currentSource='';return}
 currentSource=buildSource(rows);
 const hash=[...currentSource].reduce((a,c)=>((a*31+c.charCodeAt(0))>>>0),2166136261).toString(16);
 const id='sc-'+Date.now().toString(36);
 const rec={id,name:val('scriptName'),entity:val('scriptEntity'),model:val('cognitionModel'),records:rows.length,version:1,hash,created:new Date().toISOString(),source:currentSource};
 scripts.unshift(rec);scripts=scripts.slice(0,100);save();$('scriptPreview').textContent=currentSource;$('forgeStatus').textContent=`Generated and indexed ${id}. Source is inspectable and downloadable; not auto-executed.`;renderScripts();
};
$('copyScript').onclick=async()=>{if(!currentSource)return;$('forgeStatus').textContent='';try{await navigator.clipboard.writeText(currentSource);$('forgeStatus').textContent='Source copied.'}catch{$('forgeStatus').textContent='Clipboard unavailable in this browser; use Download .js.'}};
$('downloadScript').onclick=()=>{if(currentSource)download(slug(val('scriptName'))+'.js',currentSource,'text/javascript')};
$('exportScriptIndex').onclick=()=>download('aetherforge-script-index.json',JSON.stringify({schema:'aetherforge-script-index-v1',exported:new Date().toISOString(),scripts:scripts.map(({source,...meta})=>({...meta,source}))},null,2));
render();
