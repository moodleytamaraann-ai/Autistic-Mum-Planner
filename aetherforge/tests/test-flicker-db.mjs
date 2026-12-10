import fs from 'fs';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS: ' : 'FAIL: ') + m); if (!c) fails++; };
const db = JSON.parse(fs.readFileSync(new URL('../docs/data/flicker_rate.json', import.meta.url)));
const labels = ['source-derived', 'calculated', 'assumed', 'artistic', 'observed', 'sample'];
ok(db.schema === 'aetherforge.flicker-db', 'schema name is correct');
ok(db.entries.length >= 4, 'at least four records');
for (const e of db.entries) {
  ok(labels.includes(e.evidence_label), `${e.id}: has a valid evidence label`);
  ok(typeof e.source_url === 'string' && e.source_url.length > 0, `${e.id}: has a source`);
  if (e.evidence_label === 'source-derived') ok(e.status !== undefined, `${e.id}: source-derived records state their status`);
}
ok(db.entries.filter(e => e.evidence_label === 'sample').every(e => /SAMPLE/.test(e.status + e.method)), 'every sample record is marked SAMPLE');
ok(db.scaling_law.c > 0 && db.scaling_law.formula.includes('sqrt'), 'scaling law is defined');
ok(db.influences.every(i => labels.includes(i.label)), 'every influence has a label');
console.log(fails ? `\n${fails} FAILED` : '\nflicker database tests passed'); process.exit(fails ? 1 : 0);
