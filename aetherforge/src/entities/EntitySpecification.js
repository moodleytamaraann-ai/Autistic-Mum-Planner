/** Reusable, composable entity authoring profiles. Values are authored defaults, not biological constants. */
export const BASELINES = {
  human_child: {id:'human_child',label:'Human · child',class:'human',stage:'child',capabilities:{vision:true,eyeGaze:true,headOrientation:true,bodyOrientation:true,gesture:true,vocalisation:true},limits:{visualRange:0.82,headMobility:0.88,bodyMobility:0.82},signalConvention:'human_social',evidence:'hypothesis'},
  human_adult: {id:'human_adult',label:'Human · adult',class:'human',stage:'adult',capabilities:{vision:true,eyeGaze:true,headOrientation:true,bodyOrientation:true,gesture:true,vocalisation:true},limits:{visualRange:1,headMobility:1,bodyMobility:1},signalConvention:'human_social',evidence:'hypothesis'},
  dog: {id:'dog',label:'Dog · general canine',class:'dog',stage:'unspecified',capabilities:{vision:true,eyeGaze:true,headOrientation:true,bodyOrientation:true,gesture:true,vocalisation:true},limits:{visualRange:0.78,headMobility:0.9,bodyMobility:0.9},signalConvention:'canine_social',evidence:'hypothesis'},
  cat: {id:'cat',label:'Cat · general feline',class:'cat',stage:'unspecified',capabilities:{vision:true,eyeGaze:true,headOrientation:true,bodyOrientation:true,gesture:true,vocalisation:true},limits:{visualRange:0.86,headMobility:0.92,bodyMobility:0.92},signalConvention:'feline_social',evidence:'hypothesis'}
};
export const PERSONALITY_PRESETS = {
  trusting:{label:'Trusting',trust:0.85,caution:0.2,sociability:0.7,curiosity:0.6,reactivity:0.25,approach:0.65},
  wary:{label:'Wary',trust:0.2,caution:0.85,sociability:0.25,curiosity:0.35,reactivity:0.7,approach:0.2},
  curious:{label:'Curious',trust:0.5,caution:0.4,sociability:0.5,curiosity:0.9,reactivity:0.35,approach:0.6},
  confident:{label:'Confident',trust:0.65,caution:0.25,sociability:0.6,curiosity:0.65,reactivity:0.2,approach:0.75},
  reserved:{label:'Reserved',trust:0.35,caution:0.6,sociability:0.15,curiosity:0.4,reactivity:0.35,approach:0.25}
};
const clamp=v=>Math.max(0,Math.min(1,Number(v)||0));
export function composeEntity({id,name,baseline='dog',personality='wary',modifiers={},individual={}}){
 const base=BASELINES[baseline]; if(!base) throw new Error(`Unknown baseline: ${baseline}`);
 const preset=PERSONALITY_PRESETS[personality]; if(!preset) throw new Error(`Unknown personality: ${personality}`);
 const limits={...base.limits,...modifiers.limits};
 for(const [k,v] of Object.entries(limits)) limits[k]=clamp(v);
 const tendencies={...Object.fromEntries(Object.entries(preset).filter(([k])=>k!=='label')),...modifiers.tendencies};
 for(const [k,v] of Object.entries(tendencies)) tendencies[k]=clamp(v);
 return {schema:'aetherforge.entity-spec',version:'1.0',id:id||`entity-${Date.now()}`,name:name||base.label,classification:{baseline:base.id,class:base.class,stage:base.stage},capabilities:{...base.capabilities,...modifiers.capabilities},physical:{...limits},signalConvention:base.signalConvention,personality:{preset,label:preset.label,tendencies},individual:{...individual},provenance:{baselineEvidence:base.evidence,overrides:Object.keys(modifiers),individualFields:Object.keys(individual)}};
}
export function validateEntitySpec(e){const errors=[];if(e?.schema!=='aetherforge.entity-spec')errors.push('Unsupported entity specification');if(!e?.name)errors.push('Entity name is required');if(!BASELINES[e?.classification?.baseline])errors.push('A valid baseline is required');if(!e?.capabilities||!e?.personality?.tendencies)errors.push('Capabilities and personality tendencies are required');return {valid:errors.length===0,errors};}
