/** Deterministic, inspectable knowledge + episode-memory bridge. */
export class KnowledgeMemoryEngine {
  constructor({storageKey='af-knowledge-index-v08',memoryKey='af-episode-memory-v09',records=null}={}) {
    this.storageKey=storageKey; this.memoryKey=memoryKey; this.records=records;
    this.memory=this.read(memoryKey,[]);
  }
  read(key,fallback){try{return JSON.parse(globalThis.localStorage?.getItem(key)||'null')??fallback}catch{return fallback}}
  getRecords(){return this.records??this.read(this.storageKey,[])}
  evaluate({entity,stimulus,contextRisk=0,caution=.5}={}){
    if(!stimulus)return {known:false,reason:'No stimulus selected',risk:0,response:null,record:null,memory:[]};
    const rows=this.getRecords().filter(r=>String(r.entity).trim().toLowerCase()===String(entity||'').trim().toLowerCase()&&String(r.stimulus).trim().toLowerCase()===String(stimulus).trim().toLowerCase());
    const record=rows.at(-1); const memory=this.memory.filter(m=>m.entity===entity&&m.stimulus.toLowerCase()===stimulus.toLowerCase()).slice(-5);
    if(!record)return {known:false,reason:'No matching entity–stimulus knowledge record',risk:0,response:null,record:null,memory};
    const clamp=n=>Math.max(0,Math.min(1,Number(n)||0));
    const familiarity=clamp(record.familiarity);
    const risk=clamp((clamp(record.threat)*.45+clamp(record.vulnerability)*.25+clamp(contextRisk)*.20+clamp(caution)*.10)*(1-familiarity*.35));
    return {known:true,risk,response:record.response,confidence:record.confidence,knowledgeId:record.id,context:record.context,evidence:record.evidence,familiarity,interest:clamp(record.interest),vulnerability:clamp(record.vulnerability),memory,reason:`${record.confidence} record ${record.id}; threat ${Math.round(record.threat*100)}%, familiarity ${Math.round(familiarity*100)}%, vulnerability ${Math.round(record.vulnerability*100)}%.`};
  }
  remember({entity,stimulus,decision,outcome='pending',knowledgeId=null}={}){
    if(!stimulus)return null;
    const episode={id:`ep-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`,entity,stimulus,decision,outcome,knowledgeId,at:new Date().toISOString()};
    this.memory.push(episode);this.memory=this.memory.slice(-500);
    try{globalThis.localStorage?.setItem(this.memoryKey,JSON.stringify(this.memory))}catch{}
    return episode;
  }
  export(){return {schema:'aetherforge-episode-memory-v1',episodes:this.memory}}
}
