// Generic, entity-agnostic intelligence pipeline.
export class EntityIntelligenceCore {
  constructor({profile, decisionStrategy, knowledgeEngine = null, entityName = null}) {
    this.profile = profile;
    this.decisionStrategy = decisionStrategy;
    this.lastDecision = null;
    this.knowledgeEngine = knowledgeEngine;
    this.entityName = entityName || profile.name || profile.id;
  }
  perceive(worldSnapshot) {
    return this.profile.perception.map(sensor => sensor(worldSnapshot));
  }
  interpret(perceptions, internalState) {
    return this.profile.interpret(perceptions, internalState);
  }
  decide(interpretation, internalState) {
    return this.decisionStrategy.select({
      candidates: this.profile.behaviours,
      interpretation,
      internalState,
      score: this.profile.scoreBehaviour
    });
  }
  executeIntent(decision, internalState) {
    const behaviour = this.profile.behaviours.find(b => b.id === decision.selected);
    const nextState = this.profile.updateState
      ? this.profile.updateState(internalState, behaviour, decision)
      : {...internalState};
    this.lastDecision = { ...decision, behaviour, nextState };
    return this.lastDecision;
  }
  tick(worldSnapshot, internalState) {
    const perceptions = this.perceive(worldSnapshot);
    const interpretation = this.interpret(perceptions, internalState);
    const stimulus = worldSnapshot.stimulus || null;
    const knowledge = this.knowledgeEngine?.evaluate({entity:this.entityName, stimulus, contextRisk:interpretation.risk ?? worldSnapshot.threat ?? 0, caution:internalState.personality?.caution ?? 0.5}) ?? null;
    if (knowledge) interpretation.knowledge = knowledge;
    const decision = this.decide(interpretation, internalState);
    const execution = this.executeIntent(decision, internalState);
    if (knowledge?.known) this.knowledgeEngine.remember({entity:this.entityName,stimulus,decision:decision.selected,outcome:'decision-selected',knowledgeId:knowledge.knowledgeId});
    return { perceptions, interpretation, decision, execution, knowledge };
  }
}
