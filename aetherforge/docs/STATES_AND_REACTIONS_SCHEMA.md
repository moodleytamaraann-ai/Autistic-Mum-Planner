# Parts, states and reactions: schema design (v1.1-draft)

Status: **design for sign-off. Nothing here is implemented.** The example is `docs/examples/tree.example.json`.
Aim: any entity can be made of parts that have materials and states, sense their surroundings, change state by rules, and give things off in each state. Fire spreading onto a tree is the first proof. The same model is meant to carry over to regions of an image later.

## 1. Why a new layer

Today a script has tendencies (numbers) and reactions (when a sense is above or below a level, scale or add to a tendency). That is enough for continuous behaviour such as wind shortening a flame. It cannot say that a leaf is *now burning* and therefore *gives off heat*, or that a trunk has been *charred*. Those are states with outputs and one-way transitions.

## 2. What is added (all optional, so existing scripts stay valid and unchanged)

| Field | Meaning |
|---|---|
| `type: "structure"` | New type: an entity made of parts. The six existing types are unchanged. |
| `materials` | Named property sets. Each value carries `value`, `unit` and `label`. |
| `parts` | The kinds of part: `id`, `kind`, `count`, `material`, `attachedTo`. |
| `setup.layout` | Parameters of the generator that places the parts (artistic). `partLimit` caps cost. |
| `states` | The states a part can be in. Each can have `writes` (heat, smoke), `spawns` (embers) and `look` (artistic hints only). |
| `initialState` | Where every part starts. |
| `transitions` | `from`, `to`, `when`, `label`. `when` can test a sense above or below a level `for` a time, test a sense against a material property (`aboveMaterial`), combine conditions (`any`, `all`), or test `elapsedInState`. |
| New measures for tests | `firstIgnited`, `partsInState:<part>:<state>`, `partsBurning`, `swayRatio:<partA>:<partB>`. |
| New senses | `flameContact`, `emberLanding`, `wetness`, alongside the existing `heat` and `wind`. |

The existing `reactions` keep working for continuous tendencies. A reaction may also target a material property (`"material": "*"`) or a part (`"part": "*"`).

## 3. How fire spreads without being scripted

1. A part in the `flaming` state writes heat into the shared heat field at its position and spawns embers.
2. Another part senses that heat (or an ember landing) at its own position.
3. Its transitions decide whether it dries, smoulders, flames, chars or turns to ash.

So spread, order (leaves first, trunk last) and distance limits come from the numbers, not from a script that names who ignites whom. The same rule works between two trees, or a tree and a fence.

## 4. Validator rules (to be implemented, with tests that reject each case)

- Every `transitions.from` and `to`, and `initialState`, must be a defined state. At most one `terminal` state needs no outgoing transition.
- Every state must be reachable from `initialState`.
- Every `when.sense` must be in `senses`. Every `aboveMaterial` must name a property that all used materials define.
- Every part's `material`, and every `attachedTo`, must exist. No cycles in `attachedTo`.
- Every value in `materials` has a `label` from the five allowed (`source-derived` needs a source, `sample` may not carry one). Same rule as today.
- Part count after layout must not exceed `partLimit` (hard maximum 200 per structure).
- `look` is advisory: it never changes the simulation or a hash.

## 5. Cost and determinism

- Parts are stepped in a fixed order with the existing seeded random numbers. The same seed gives the same result.
- Heat is read from the shared field, which already exists, so a tree with 100 parts costs a few thousand small operations per step. To be measured, not assumed.
- Leaves are clusters (18 in the example), not single leaves. Single leaves can be a later option.

## 6. What this is not

- Not a validated wildfire or wood-combustion model. Ignition heat, moisture, burn times and char rates are ASSUMED placeholders.
- Not a renderer. `look` hints are artistic and feed the Studio later.
- Not image understanding. For an image, regions would play the role of parts and a material would be assigned to each region. That is a later phase.

## 7. Generality check (before rolling out)

After the tree, the gecko gets states through the same fields. For example `calm → alert → fleeing → sheltering → recovered`, with transitions on `disturbance` and `heat`, plus a `scorched` state when heat exposure stays high. If that cannot be expressed without changing the standard, the standard is fixed before more entities are converted.

## 8. Questions for sign-off

1. **Part granularity:** leaf clusters (about 18) rather than single leaves. Agree?
2. **Heat:** parts read and write the existing shared heat field (no separate heat model). Agree?
3. **Sway:** wind bending is a render-level effect scaled by material stiffness and does not change ignition. Agree?
4. **Ash and fall:** burnt parts fade or drop as a visual change, not as new physical objects, in the first version. Agree?
5. **Time scale:** a tree burn can take minutes. Tests may run up to an hour (the standard now allows 3600 s). Agree?
