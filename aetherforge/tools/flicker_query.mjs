// Reads docs/data/flicker_rate.json. Usage:
//   node tools/flicker_query.mjs                 list the records
//   node tools/flicker_query.mjs predict 0.1     predicted flicker (Hz) for a diameter in metres, using the scaling law
import fs from 'fs';
const db = JSON.parse(fs.readFileSync(new URL('../docs/data/flicker_rate.json', import.meta.url)));
const [cmd, arg] = process.argv.slice(2);
if (cmd === 'predict') {
  const d = Number(arg); if (!(d > 0)) { console.log('give a diameter in metres, e.g. 0.1'); process.exit(1); }
  const f = db.scaling_law.c * Math.sqrt(9.81 / d);
  console.log(`f = ${db.scaling_law.c} * sqrt(9.81 / ${d}) = ${f.toFixed(2)} Hz  [${db.scaling_law.label}, ${db.scaling_law.status}]`);
} else {
  for (const e of db.entries) console.log(`${e.id.padEnd(30)} ${String(e.measured_hz ?? '-').padStart(6)} Hz  ${e.evidence_label.padEnd(15)} ${e.status}`);
}
