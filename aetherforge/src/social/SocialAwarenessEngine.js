/** Deterministic, inspectable social cue pipeline. Signals are evidence, never direct access to intent. */
const clamp=v=>Math.max(0,Math.min(1,v));
export class SocialAwarenessEngine {
 evaluate({observer,target,environment,history=[]}){
  const visible=environment.visible!==false;
  const distance=clamp(environment.distance??0.4);
  const detectability=visible?clamp((1-distance)*observer.physical.visualRange):0;
  const targetGaze=target.signal?.gazeTarget===observer.id||target.signal?.gazeTarget==='observer';
  const targetBody=target.signal?.bodyOrientation===observer.id||target.signal?.bodyOrientation==='observer';
  const targetHead=target.signal?.headOrientation===observer.id||target.signal?.headOrientation==='observer';
  const mutualGaze=visible&&observer.signal?.gazeTarget==='target'&&targetGaze;
  const cue={detectability,gazeDetected:visible&&targetGaze&&detectability>.12,headDetected:visible&&targetHead&&detectability>.08,bodyDetected:visible&&targetBody&&detectability>.08,mutualGaze};
  const p=observer.personality.tendencies;
  const familiarity=clamp(environment.familiarity??0);
  const approachSignal=(cue.gazeDetected?.18:0)+(cue.headDetected?.12:0)+(cue.bodyDetected?.16:0);
  const cautionSignal=p.caution*.42+p.reactivity*.22+(1-familiarity)*.22;
  const interpretations=[];
  if(cue.gazeDetected) interpretations.push({meaning:'directed_attention',confidence:.45+familiarity*.2,source:'gaze'});
  if(cue.bodyDetected) interpretations.push({meaning:'body_orientation_toward_observer',confidence:.5,source:'body'});
  if(cue.headDetected) interpretations.push({meaning:'head_orientation_toward_observer',confidence:.5,source:'head'});
  if(!visible) interpretations.push({meaning:'target_not_visible',confidence:1,source:'visibility'});
  // The same signals can support different actions depending on individual tendencies and prior outcomes.
  const approach=approachSignal*p.trust*(.45+p.approach*.55)*(1-cautionSignal*.55);
  const withdraw=(cautionSignal*(.35+approachSignal*.65))*(1-p.trust*.35);
  const observe=.18+p.curiosity*.22+(cue.gazeDetected?.2:0)+(cue.bodyDetected?.12:0);
  const ranked=[{id:'approach',score:approach},{id:'withdraw',score:withdraw},{id:'observe',score:observe},{id:'ignore',score:visible?.12:.3}].sort((a,b)=>b.score-a.score);
  const prior=history.filter(h=>h.targetId===target.id).length;
  return {observer:observer.id,target:target.id,cues:cue,interpretations,uncertainty:interpretations.length?1-Math.max(...interpretations.map(x=>x.confidence)):.85,priorEncounters:prior,ranked,selected:ranked[0].id,reason:`${ranked[0].id} ranked highest from detected cues, personality tendencies and familiarity. No intention is assumed.`};
 }
}
