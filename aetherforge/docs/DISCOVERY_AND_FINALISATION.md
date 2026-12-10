# How a behaviour script is discovered and finalised

This is part of the project intel. Every script (fire, smoke, snow, and any later element, object or creature) goes through the same loop. A script is only "finished" when the gate at the end of this document is met and recorded in `INTEL_LOG.md`.

## 1. Purpose
A script states how something behaves: what it senses, what it changes, and how it reacts. The discovery process decides each number and each behaviour, records where it came from, and proves it does what it claims.

## 2. The discovery loop

| Step | What we do | Exit criterion |
|---|---|---|
| **1. Survey** | List what already exists: in the studio (visual presets, effects), in the Live Scene, and in the knowledge base. Record each item's limits. | Every existing version of the element is listed, with what it does and does not do. |
| **2. Question** | State what the new script must do, as observable behaviour (for example "flames lean downwind"), not as a feeling. | Each question can be answered yes or no by a test. |
| **3. Hypothesis** | Propose each tendency value with an evidence label (section 3). | Every tendency has a value, a unit, a safe range and a label. |
| **4. Build** | Write the script as data, run it through the shared runtime, and inspect the result. | The validator accepts it; the runtime runs it with no errors. |
| **5. Test** | Write built-in tests for each behaviour from step 2 and run them on the standard bench. Run twice to check replay. | Every test passes; replay gives the same fingerprint. |
| **6. Compare** | Compare the behaviour with reference footage or measured data where it exists. Record agreement or disagreement. | Each visible behaviour has a comparison note, or "no reference yet". |
| **7. Review** | A person looks at the result in the studio and signs off the look and the behaviour. | Sign-off recorded with the date, and any change requested. |

Steps 4 to 7 repeat until the gate is met. Each repeat that changes a value adds a line to the intel log.

## 3. Evidence labels: what each one allows

| Label | Meaning | Allowed claim | Requirement |
|---|---|---|---|
| `source-derived` | Taken from published work. | "Based on X." | A citation or a Brain knowledge-item id. Without one it cannot carry this label. |
| `calculated` | Worked out from other values by a stated formula. | "Calculated from Y." | The formula is written in the note. |
| `assumed` | An authored judgement: plausible, not proven. | "Chosen to behave like this." | A note saying why. |
| `artistic` | Chosen for how it looks. | "Looks right." Never presented as physics. | A note saying it is artistic. |
| `sample` | A placeholder estimate so the process can run. | Nothing. It is never presented as real data. | Marked SAMPLE in the value's note. Cannot carry a citation. Replaced by a measured or sourced value before any sign-off. |

Promotion rules:
- `assumed` becomes `source-derived` only when a citation is added and checked. It is never upgraded on the strength of a single test.
- A value is `observed` only when it is compared against footage or a measurement (step 6), with the comparison recorded.
- Values chosen to make a test pass are recorded as tuning, not as evidence.

## 4. How a value is chosen (in this order)
1. **Published source** where one applies (for example a flame-height correlation). Check it before using it.
2. **Calculation** from other values in the script, with the formula written down.
3. **Comparison** with reference footage or a measurement, adjusting the assumed value until the behaviour matches the reference.
4. **Artistic tuning** by eye, labelled as such.

We stop at the first level that gives a defensible value, and we record the level used.

## 5. Tests are the acceptance criteria
- Each test states one behaviour and a threshold. The threshold is written with its reason in the intel log.
- Comparison tests check the direction of an effect (for example, flames are shorter in damp air), not a precise number. Precise numbers need a reference.
- A test is never changed to make a script pass. If a test is wrong, the reason is logged and the test is replaced with a better one.

## 6. Finalisation gate
A script moves from **draft** to **reviewed**, and then to **approved**, only when all of the following hold.

**To reach `reviewed`:**
- The validator accepts the script with no errors.
- Every built-in test passes, both on the standard bench and in the browser click-through.
- Replay gives the same fingerprint on two runs.
- Every tendency has a label, and every `source-derived` tendency has a citation or a Brain id.
- Every reaction names the sense it reacts to, and that sense is in the senses list.
- The intel log has an entry with the questions, the values chosen and why, and the test results.

**To reach `approved`:**
- A person has reviewed the behaviour in the studio and recorded sign-off with the date.
- Where a reference exists, the comparison note is written and any mismatch is either fixed or accepted with a reason.
- Any open question in the intel log is either answered or marked as accepted risk.

## 7. What "perfect" means here
Perfect is defined per script, in its questions. For fire it means: each behaviour in the question list is visible, has a test, and has been reviewed by a person against the intended look. It does not mean physically exact. Where a value is not physics, the script says so.

## 8. Recording
- The intel log (`INTEL_LOG.md`) holds one entry per script, with the date, questions, values, evidence labels, test results, comparisons, sign-off and open questions.
- Each value change is a new line in the entry, so the history of how a script was finalised can be read back.
