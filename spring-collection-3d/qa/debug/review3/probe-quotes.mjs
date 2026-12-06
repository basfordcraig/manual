import fs from 'node:fs';
const man = fs.readFileSync('../../../spec/manual.md','utf8').replace(/\s+/g,' ').replace(/[*_`]/g,'');
const norm = s => s.replace(/\s+/g,' ').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").trim();
const manN = norm(man).toLowerCase();
const files = ['sheet-live.txt','parts-live.txt','steps-live.txt','rest-live.txt'];
const seen = new Set();
for (const f of files) {
  const t = fs.readFileSync(f,'utf8');
  const re = /“([^”]{12,})”|"([^"\n]{12,})"/g; let m;
  while ((m = re.exec(t))) {
    const q = norm(m[1]||m[2]); if (seen.has(q)) continue; seen.add(q);
    const ql = q.toLowerCase().replace(/[.,;:]$/,'');
    if (!manN.includes(ql)) console.log(f, '| NOT IN MANUAL:', q);
  }
}
console.log('quotes checked', seen.size);
