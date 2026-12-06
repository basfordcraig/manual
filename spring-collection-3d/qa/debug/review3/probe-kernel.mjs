import fs from 'node:fs';
import * as K from '../../../src/model/index.js';
const spec = JSON.parse(fs.readFileSync(new URL('../../../spec/model-spec.json', import.meta.url), 'utf8'));
const site = K.resolveSite(spec, {});
const L = K.buildLayout(spec, site, K.FINAL_STATE);
const f = (x) => typeof x === 'number' ? +x.toFixed(4) : x;
const show = (o, depth=0) => { const out = {}; for (const [k,v] of Object.entries(o)) { if (typeof v === 'function') out[k] = 'fn'; else if (typeof v === 'number') out[k] = f(v); else if (Array.isArray(v)) out[k] = v.length > 12 ? `[${v.length}]` : JSON.parse(JSON.stringify(v, (kk, vv) => typeof vv === 'number' ? f(vv) : vv)); else if (v && typeof v === 'object' && depth < 2) out[k] = show(v, depth+1); else out[k] = typeof v; } return out; };
const {spec:_s, site:_si, state:_st, ...rest} = L; console.log(JSON.stringify(show(rest), null, 0).replace(/},/g,"},\n"));
