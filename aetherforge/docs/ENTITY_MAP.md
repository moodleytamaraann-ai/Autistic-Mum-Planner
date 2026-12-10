# Entity map

Every aspect of an entity that needs intelligence, who owns it, and where it stands. The flame is the first worked example: it's the simplest entity that touches every owner.

## Owners

| Owner | Decides | Lives in |
|---|---|---|
| **AetherForge (behaviour)** | how things move, react, time themselves and interact | this app, the script runtime |
| **Sound engineering** | what each element sounds like, and how sound follows behaviour | the Live scene soundscape (for now) |
| **Motion Studio (render)** | camera, light on the scene, motion blur, grade, final image | the Motion Studio |
| **Image generator (future)** | textures, appearance, colour and detail of every element | not started |
| **Shared data** | recorded values (for example flicker rates), and the contract between apps | `docs/data/`, the behaviour-stream format |

## The map

| Aspect | What must be known | Owner | Status |
|---|---|---|---|
| **Fuel and burning** | fuel load, burn rate, stages (flame, smoulder, out) | AetherForge | built |
| **Heat release** | heat output, how far heat reaches, what it warms | AetherForge | built |
| **Flame motion** | rise, lean with wind, decay, turbulence | AetherForge | built (approximate) |
| **Flicker** | flicker frequency, how it varies with size and fuel | AetherForge, from shared data | partial (records exist, not yet in the model) |
| **Flame height and width** | size as a function of heat and fuel | AetherForge | partial |
| **Embers** | rate, size, lifetime, landing, what they ignite | AetherForge | built |
| **Smoke** | how much, how it rises and bends | AetherForge | built (through the smoke channel) |
| **Ignition of other things** | what catches, how fast, when it burns away | AetherForge | built for light material |
| **Light output** | brightness, colour temperature, how it flickers | AetherForge sends values; Motion Studio renders | not started (data only) |
| **Sound: crackle and roar** | crackle rate and size, roar level, tied to heat and burning | Sound engineering | not started |
| **Camera and motion blur** | shutter, exposure, how fast motion blurs | Motion Studio | not started |
| **Grade and colour** | final colour, contrast, look | Motion Studio | not started |
| **Image and texture** | how the flame and smoke look | Image generator (future) | not started |
| **Timing and cues** | ignite, gust, dim at set times | AetherForge, set by a director in the timeline | partial |
| **Interaction with a subject** | flames and embers wrap or avoid a person | AetherForge, using the Motion Studio's subject outline | not started |

## What a realistic moving flame needs (the variables)

1. **Fuel and burn rate:** how long it lasts and how it changes over time.
2. **Heat:** drives flame size, brightness and how far it warms things.
3. **Flicker frequency:** from the flicker database (3–10 Hz depending on size, source-derived but unverified).
4. **Flame height and width:** from heat, fuel and size.
5. **Lean and turbulence:** from wind, and the size of the eddies that break the flame up.
6. **Embers:** rate, size, lifetime, and how they cool.
7. **Smoke:** amount and how it rises.
8. **Light:** intensity and colour temperature, sent to the Motion Studio.
9. **Sound:** crackle timing and roar, tied to burning.
10. **Camera and image:** motion blur and exposure in the Motion Studio, texture from the image generator.

## Open research for the flame

- **Flicker by size and fuel:** full NIST and puffing papers, and at least one flame of known size. (See `docs/data/flicker_rate.json`.)
- **Wind and flame shape:** how cross-flow changes lean and turbulence.
- **Flame height:** a correlation for height from heat release. The Heskestad correlation is a candidate to check.
- **Ember behaviour:** size and lifetime distributions for a wood fire.
- **Light output:** brightness and colour temperature against fuel and flame size, for the Motion Studio.

## How to use this

- Each row becomes a test when it's built, the same way fire's behaviour does.
- A row is "done" when its owner has signed it off against the finalisation gate in `docs/DISCOVERY_AND_FINALISATION.md`.
- New aspects (smoke, snow, creatures) get their own rows here before any work starts on them.
