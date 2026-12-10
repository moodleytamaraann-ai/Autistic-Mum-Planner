// Gecko-specific sensing, interpretation and behaviour priorities. No rules live in the shared core.
export const geckoProfile = {
 id:"animal.gecko", name:"Gecko · Environmental explorer", autonomyTier:2,
 perception:[
  w=>({key:"temperature",value:w.heat}),
  w=>({key:"light",value:w.light}),
  w=>({key:"cover",value:w.shelter}),
  w=>({key:"threat",value:w.threat}),
  w=>({key:"space",value:w.obstacles}),
  w=>({key:"wind",value:w.wind??0}),
  w=>({key:"visibility",value:w.visibility??1}),
  w=>({key:"disturbance",value:w.noise??0})
 ],
 interpret(ps,state){const p=Object.fromEntries(ps.map(x=>[x.key,x.value]));return {...p,thermalComfort:1-Math.min(1,Math.abs(p.temperature-.58)*1.8),risk:p.threat*(1-p.cover*.65)+p.disturbance*.12,windExposure:p.wind*(1-p.cover*.45),visibility:p.visibility,energy:state.energy};},
 behaviours:[
  {id:"bask",label:"BASK IN WARMTH",intent:"bask"},
  {id:"shade",label:"SEEK SHADE",intent:"shade"},
  {id:"shelter",label:"MOVE TO COVER",intent:"shelter"},
  {id:"explore",label:"EXPLORE",intent:"explore"},
  {id:"observe",label:"PAUSE / OBSERVE",intent:"observe"},
  {id:"retreat",label:"RETREAT FROM THREAT",intent:"retreat"}
 ],
 scoreBehaviour(b,i,s){const k=i.knowledge;const knowledgeShift=k?.known?({retreat:k.risk*.72,observe:k.risk*.22,explore:-k.risk*.30,shelter:k.risk*.34}[b.id]||0):0;const base=({
  bask:.12+i.temperature*.48+i.light*.22-i.threat*.28,
  shade:.08+i.light*.58+(1-i.temperature)*.28,
  shelter:.05+i.cover*.45+i.risk*.42+i.windExposure*.18,
  explore:.12+i.energy*.38+(1-i.threat)*.32+(1-i.cover)*.08-i.windExposure*.10-i.disturbance*.08,
  observe:.10+i.threat*.22+(1-i.energy)*.26+i.disturbance*.12,
  retreat:.02+i.risk*.92
 })[b.id]??0;return base+knowledgeShift;},
 updateState(s,b){return {...s,ticks:s.ticks+1,lastBehaviour:b.id,energy:Math.max(.08,Math.min(1,s.energy+(b.id==="bask"?.001:b.id==="explore"?-.0015:.0002)))};}
};
