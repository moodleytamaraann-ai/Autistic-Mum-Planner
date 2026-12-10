// Blueprint registry: validates declarative descriptors before exposing a runtime entity.
const REQUIRED = ['id','name','entityType','autonomyTier','decisionStrategy','perceptionCapabilities','behaviourIds','simulationAdapter'];
export function validateBlueprint(bp, profile, AdapterCtor) {
  const errors = [];
  for (const key of REQUIRED) if (!(key in bp)) errors.push(`Missing required field: ${key}`);
  if (bp.schemaVersion !== '0.1') errors.push(`Unsupported schemaVersion: ${bp.schemaVersion ?? 'missing'}`);
  if (!Number.isInteger(bp.autonomyTier) || bp.autonomyTier < 0 || bp.autonomyTier > 4) errors.push('autonomyTier must be an integer from 0 to 4');
  if (!Array.isArray(bp.perceptionCapabilities) || !bp.perceptionCapabilities.length) errors.push('perceptionCapabilities must be a non-empty array');
  if (!Array.isArray(bp.behaviourIds) || !bp.behaviourIds.length) errors.push('behaviourIds must be a non-empty array');
  if (!profile || profile.id !== bp.id) errors.push('Blueprint id does not match its profile');
  if (profile && Array.isArray(bp.behaviourIds)) {
    const actual = new Set((profile.behaviours || []).map(x => x.id));
    for (const id of bp.behaviourIds) if (!actual.has(id)) errors.push(`Blueprint references unknown behaviour: ${id}`);
  }
  if (typeof AdapterCtor !== 'function') errors.push(`Adapter constructor unavailable: ${bp.simulationAdapter}`);
  if (profile && typeof profile.interpret !== 'function') errors.push('Profile must provide interpret()');
  if (profile && typeof profile.scoreBehaviour !== 'function') errors.push('Profile must provide scoreBehaviour()');
  return { valid: errors.length === 0, errors };
}

export async function loadBlueprintRegistry({ manifestUrls, modules }) {
  const registry = {};
  for (const url of manifestUrls) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Blueprint load failed (${response.status}): ${url}`);
    const blueprint = await response.json();
    const binding = modules[blueprint.id];
    if (!binding) throw new Error(`No runtime binding registered for blueprint: ${blueprint.id}`);
    const result = validateBlueprint(blueprint, binding.profile, binding.Adapter);
    if (!result.valid) throw new Error(`Invalid blueprint ${blueprint.id}: ${result.errors.join('; ')}`);
    registry[blueprint.id] = { blueprint, profile: binding.profile, Adapter: binding.Adapter };
  }
  if (!Object.keys(registry).length) throw new Error('No valid entity blueprints were loaded');
  return registry;
}
