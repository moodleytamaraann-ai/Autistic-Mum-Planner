// Smoke-specific profile. The generic core does not contain smoke rules.
export const smokeProfile = {
  id: "smoke.context-plume",
  name: "Smoke · Context-aware plume",
  autonomyTier: 2,
  perception: [
    w => ({key:"airflow", value:w.wind, direction:w.windDirection}),
    w => ({key:"thermal", value:w.heat}),
    w => ({key:"confinement", value:w.confinement}),
    w => ({key:"opening", value:w.opening}),
    w => ({key:"obstacles", value:w.obstacles}),
    w => ({key:"energy", value:w.energy})
  ],
  interpret(perceptions, state) {
    const p = Object.fromEntries(perceptions.map(x=>[x.key,x]));
    const constraint = p.confinement.value>.7 ? "strong confinement"
      : p.obstacles.value>.65 ? "dense obstacles"
      : p.opening.value>.7 ? "available opening" : "limited constraints";
    return {
      airflow:p.airflow.value, windDirection:p.airflow.direction,
      heat:p.thermal.value, confinement:p.confinement.value,
      opening:p.opening.value, obstacles:p.obstacles.value,
      energy:p.energy.value, constraint,
      condition: state.energy>.65 ? "high energy" : state.energy>.3 ? "moderate energy" : "low energy"
    };
  },
  behaviours: [
    {id:"expand",label:"EXPAND",intent:"radial-expansion"},
    {id:"rise",label:"RISE",intent:"buoyant-rise"},
    {id:"drift",label:"DRIFT WITH AIRFLOW",intent:"airflow-drift"},
    {id:"deflect",label:"DEFLECT AROUND OBSTACLES",intent:"obstacle-deflection"},
    {id:"escape",label:"MOVE TOWARD OPENING",intent:"opening-seeking"},
    {id:"confine",label:"ACCUMULATE / CONFINED FLOW",intent:"confined-flow"},
    {id:"disperse",label:"DISPERSE",intent:"dispersal"}
  ],
  scoreBehaviour(candidate, i, state) {
    const s={
      expand:.10+i.energy*.75+i.heat*.10-i.confinement*.25,
      rise:.08+i.heat*.72+i.energy*.15-i.confinement*.10,
      drift:.05+i.airflow*.85*Math.abs(i.windDirection)+i.opening*.08,
      deflect:.04+i.obstacles*.78+i.airflow*.12,
      escape:.02+i.opening*.55+i.confinement*.40+i.airflow*.10,
      confine:.03+i.confinement*.82+(1-i.opening)*.22,
      disperse:.04+(1-i.energy)*.42+(1-i.heat)*.30+i.airflow*.14
    };
    return s[candidate.id] ?? 0;
  },
  updateState(state, behaviour) {
    return {...state, lastBehaviour:behaviour.id, ticks:state.ticks+1};
  }
};
