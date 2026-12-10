// Deterministic utility selection with behaviour hysteresis.
// A current behaviour is retained unless a competitor wins by the configured margin.
export class UtilitySelector {
  constructor({switchMargin = 0.055} = {}) { this.switchMargin = switchMargin; }
  select({candidates, interpretation, internalState, score}) {
    const ranked = candidates.map(candidate => ({
      id: candidate.id,
      label: candidate.label,
      score: score(candidate, interpretation, internalState)
    })).sort((a,b) => b.score-a.score);
    const best = ranked[0];
    const current = ranked.find(x => x.id === internalState?.lastBehaviour);
    const selected = current && best && current.id !== best.id && best.score-current.score < this.switchMargin
      ? current.id : (best?.id ?? null);
    return {selected, ranked, runnerUp: ranked[1]?.id ?? null, method:"utility-selector+hysteresis", switchMargin:this.switchMargin};
  }
}
