import fs from 'node:fs';
const root = '/home/user/manual/spring-collection-3d/';
const audit = fs.readFileSync(root + 'qa/dimension-audit.md', 'utf8');
const manual = fs.readFileSync(root + 'spec/manual.md', 'utf8');
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const M = norm(manual).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
const Mraw = norm(manual);
const quotes = [...audit.matchAll(/"([^"]{8,})"/g)].map(m => m[1]);
let bad = 0;
for (const q of new Set(quotes)) { const n = norm(q); if (!M.includes(n) && !Mraw.includes(n)) { bad++; console.log('NOT IN MANUAL:', q.slice(0, 160)); } }
console.log('quotes in audit', quotes.length, 'unique', new Set(quotes).size, 'not found', bad);
// freshness: regenerate audit to a temp location? compare with script output if script supports stdout
const spec = JSON.parse(fs.readFileSync(root + 'spec/model-spec.json', 'utf8'));
// every id of site/dims/drawn present in the audit?
for (const k of ['site', 'dims', 'drawn']) for (const d of spec[k]) if (!audit.includes('`' + d.id + '`')) console.log('MISSING FROM AUDIT', k, d.id);
// numbers elsewhere in the spec
const seen = [];
(function walk(v, path) {
  if (typeof v === 'number') seen.push([path, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => walk(x, path + '[' + (x && x.id ? x.id : i) + ']'));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], path + '.' + k);
})(spec, 'spec');
const other = seen.filter(([p]) => !/^spec\.(site|dims|drawn)\[/.test(p));
const groups = {};
for (const [p, v] of other) { const key = p.replace(/\[[^\]]+\]/g, '[]'); (groups[key] ||= []).push(v); }
console.log('NUMBERS OUTSIDE site/dims/drawn, by path:');
for (const [k, v] of Object.entries(groups)) console.log(' ', k, v.length, JSON.stringify([...new Set(v)].slice(0, 12)));
