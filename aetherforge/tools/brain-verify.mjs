// Prints md5 of each script as Postgres prints a jsonb value (document::text), to compare with the Brain:
//   select s.script_key, md5(r.document::text) from aetherforge.script_revisions r join aetherforge.scripts s on s.id = r.script_id where r.revision = s.current_revision order by 1;
import fs from 'fs';
import crypto from 'crypto';
const root = new URL('..', import.meta.url);
const byteLen = s => Buffer.byteLength(s, 'utf8');
export const pgText = v => Array.isArray(v) ? '[' + v.map(pgText).join(', ') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort((a, b) => byteLen(a) - byteLen(b) || Buffer.compare(Buffer.from(a), Buffer.from(b))).map(k => JSON.stringify(k) + ': ' + pgText(v[k])).join(', ') + '}'
  : JSON.stringify(v);
const lib = JSON.parse(fs.readFileSync(new URL('scripts/library.json', root)));
for (const id of lib.scripts.slice().sort()) { const d = JSON.parse(fs.readFileSync(new URL(`scripts/${id}.json`, root))); console.log(id + '\t' + crypto.createHash('md5').update(pgText(d)).digest('hex')); }
