import fs from 'node:fs';
const root = '/home/user/manual/spring-collection-3d/';
const audit = fs.readFileSync(root + 'qa/dimension-audit.md', 'utf8');
const manual = fs.readFileSync(root + 'spec/manual.md', 'utf8');
const prompt = fs.readFileSync('/tmp/claude-0/s/132329664151/scratchpad/PROMPT.md', 'utf8');
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const strip = (s) => norm(s).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '');
const M = strip(manual);
const spec = JSON.parse(fs.readFileSync(root + 'spec/model-spec.json', 'utf8'));
// manual.md identical to appendix B?
const appB = prompt.slice(prompt.indexOf('## HOUSE – Spring Water Collection'));
console.log('manual.md == Appendix B:', norm(manual) === norm(appB), manual.length, appB.length);
let q = 0, bad = 0, notInAudit = 0;
(function walk(v, path) {
  if (v && typeof v === 'object') {
    if (typeof v.quote === 'string') { q++; if (!M.includes(strip(v.quote))) { bad++; console.log('QUOTE NOT IN MANUAL', path, v.quote.slice(0, 100)); } if (/^spec\.(site|dims|drawn)/.test(path) && !audit.includes(v.quote)) { notInAudit++; console.log('QUOTE NOT IN AUDIT', path); } }
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, path + '[' + (x && x.id ? x.id : i) + ']')); else for (const k of Object.keys(v)) walk(v[k], path + '.' + k);
  }
})(spec, 'spec');
console.log('quotes in spec', q, 'not in manual', bad, 'site/dims quotes not in audit', notInAudit);
// audit rows per section
const rows = audit.split('\n').filter(l => /^\| \d+ \|/.test(l));
console.log('audit rows', rows.length);
// numbers inside spec strings (not quotes): digits followed by unit, check each phrase appears in the manual
const phrases = new Map();
(function walk(v, path) {
  if (typeof v === 'string' && !/\.quote$|\.url$|colour|\.id$|\.ref$/.test(path)) {
    for (const m of v.matchAll(/(\d[\d,.]*(?: ?\/ ?\d+)?)\s?(ft|feet|foot|in\b|inch(?:es)?|%|percent|gal(?:lons?)?|ppm|psi|degrees?|mil\b|hours?|days?|minutes?|years?|months?|times|micron|mg\/L|NTU|pints?|parts?)/g)) { const key = m[0]; if (!phrases.has(key)) phrases.set(key, []); phrases.get(key).push(path); }
  } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, path + '[' + (x && x.id ? x.id : i) + ']'));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], path + '.' + k);
})(spec, 'spec');
const Ml = M.toLowerCase();
const variants = (p) => { const m = p.match(/^([\d,.\/ ]+?)\s?([a-zA-Z%\/]+)$/); if (!m) return [p]; const n = m[1].trim(); const u = m[2]; const alts = { ft: ['ft', 'feet', 'foot'], feet: ['ft', 'feet', 'foot'], foot: ['ft', 'feet', 'foot'], in: ['in', 'inch', 'inches'], inches: ['in', 'inch', 'inches'], inch: ['in', 'inch', 'inches'], '%': ['%', ' percent'], gal: ['gal', 'gallons'], gallons: ['gal', 'gallons'] }[u] || [u]; return alts.flatMap(a => [n + ' ' + a, n + a]); };
console.log('NUMBER PHRASES IN SPEC TEXT NOT FOUND IN THE MANUAL (any unit spelling):');
for (const [p, paths] of phrases) { if (!variants(p).some(v => Ml.includes(v.toLowerCase()))) console.log('  ', JSON.stringify(p), 'x' + paths.length, paths.slice(0, 3).join(' ; ')); }
