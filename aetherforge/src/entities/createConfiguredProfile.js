// Creates a configured gecko-family profile without changing the shared intelligence core.
export function createConfiguredGeckoProfile(baseProfile, entity) {
  const enabled = new Set(entity.enabled || baseProfile.behaviours.map(b => b.id));
  const profile = {
    ...baseProfile,
    id: `animal.${entity.id}`,
    name: `${entity.name} · Custom explorer`,
    autonomyTier: entity.tier ?? baseProfile.autonomyTier,
    behaviours: baseProfile.behaviours.filter(b => enabled.has(b.id)),
    scoreBehaviour(candidate, interpretation, state) {
      const drives = state.personality || entity.drives || { curiosity: .65, caution: .55, comfort: .70 };
      const curiosity = drives.curiosity ?? .65;
      const caution = drives.caution ?? .55;
      const comfort = drives.comfort ?? .70;
      const threat = interpretation.threat ?? 0;
      const light = interpretation.light ?? 0;
      const temperature = interpretation.temperature ?? .5;
      const cover = interpretation.cover ?? 0;
      const risk = interpretation.risk ?? threat * (1 - cover * .65);
      const energy = state.energy ?? entity.energy ?? .7;
      const utilities = {
        bask: .06 + temperature * .34 + light * .12 + comfort * .32 + (1 - caution) * .06 - threat * .30,
        shade: .04 + light * .42 + (1 - temperature) * .20 + comfort * .12,
        shelter: .04 + cover * .32 + risk * (.28 + caution * .35) + comfort * .10,
        explore: .08 + energy * .25 + curiosity * .48 + (1 - threat) * .12 + (1 - cover) * .04,
        observe: .08 + threat * (.12 + caution * .15) + (1 - energy) * .18 + (1 - curiosity) * .12,
        retreat: .02 + risk * (.48 + caution * .5)
      };
      return Math.max(0, utilities[candidate.id] ?? 0);
    },
    updateState(state, behaviour) {
      let energy = state.energy ?? entity.energy ?? .7;
      energy = Math.max(.08, Math.min(1, energy + (behaviour.id === 'bask' ? .0015 : behaviour.id === 'explore' ? -.0018 : behaviour.id === 'retreat' ? -.0005 : .0002)));
      return { ...state, ticks: (state.ticks || 0) + 1, lastBehaviour: behaviour.id, energy };
    }
  };
  if (!profile.behaviours.length) throw new Error('A configured entity must enable at least one behaviour.');
  return profile;
}
