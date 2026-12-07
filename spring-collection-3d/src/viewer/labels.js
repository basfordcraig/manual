// HTML labels over the canvas: dimension labels, markers and part name tags.
// They always face the reader (they are plain HTML), and they never overlap:
// labels are placed in order of importance and one that would cover another is hidden.

const STYLE_ID = 'scv-style';
const CSS = `
.scv-root{position:absolute;inset:0;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;
  --scv-paper:#ffffff;--scv-ink:#1d2228;--scv-soft:#56606b;--scv-line:rgba(29,34,40,.28);--scv-accent:#c2185b;--scv-on-accent:#ffffff}
.scv-root.scv-dark{--scv-paper:#262b31;--scv-ink:#eef1f4;--scv-soft:#b3bcc6;--scv-line:rgba(238,241,244,.34);--scv-accent:#ff7ab8;--scv-on-accent:#1c0d14}
.scv-canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block;outline:none}
.scv-labels{position:absolute;inset:0;overflow:hidden;pointer-events:none;font:500 12px/1.25 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:var(--scv-ink)}
.scv-label{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none}
.scv-box{position:absolute;left:0;top:0;white-space:nowrap;pointer-events:auto;cursor:pointer;padding:3px 7px 4px;border-radius:7px;background:var(--scv-paper);
  box-shadow:0 0 0 1px var(--scv-line),0 1px 4px rgba(0,0,0,.2)}
.scv-dot{position:absolute;left:-4px;top:-4px;width:8px;height:8px;border-radius:50%;background:var(--scv-ink);box-shadow:0 0 0 2px var(--scv-paper)}
.scv-lead{position:absolute;left:0;top:0;height:0;border-top:1.5px solid var(--scv-ink);transform-origin:0 0;display:none;opacity:.75}
.scv-dim .scv-lead{border-top-width:1px;opacity:.6}
.scv-name .scv-lead{border-top-color:var(--scv-accent);opacity:1}
.scv-cap{display:block;font-size:12px;color:var(--scv-soft)}
.scv-row{display:flex;align-items:center;gap:5px}
.scv-val{font-weight:650;font-size:13px}
.scv-tag{font-size:12px;line-height:1.2;padding:0 5px 1px;border-radius:9px;border:1px solid var(--scv-soft);color:var(--scv-soft)}
.scv-st-judgment{border-style:dashed}
.scv-st-noNumber{border-style:dotted;border-width:1.5px}
.scv-st-placeholder{border-style:double;border-width:3px}
.scv-st-craig{border-style:dashed;border-width:1.5px}
.scv-st-drawn{border-style:dotted}
.scv-name .scv-box{background:var(--scv-accent);color:var(--scv-on-accent);font-weight:650;box-shadow:0 0 0 1.5px var(--scv-paper),0 1px 4px rgba(0,0,0,.25)}
.scv-name .scv-dot{background:var(--scv-accent)}
.scv-name.scv-absent .scv-box{background:var(--scv-paper);color:var(--scv-accent);box-shadow:0 0 0 1.5px var(--scv-accent)}
.scv-marker .scv-box{font-size:12.5px;padding:2px 6px 3px}
.scv-layer .scv-box{font-size:12.5px;font-weight:650;padding:2px 7px 3px}
.scv-frost .scv-box{box-shadow:0 0 0 1.5px #6bb7ea,0 1px 4px rgba(0,0,0,.2)}
.scv-message{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;
  font:500 15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--scv-ink);background:var(--scv-bg,#e9ecef)}
.scv-message div{max-width:28em}
`;

export function injectStyle(doc = document) {
  if (doc.getElementById(STYLE_ID)) return;
  const el = doc.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  doc.head.appendChild(el);
}

const MIN_SPAN_PX = 14; // a dimension line shorter than this on screen is a dot
const END_ON = 0.94; // cosine of 20 degrees: a line this close to the direction of view is seen end-on
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * item: { id, kind:'dim'|'marker'|'name'|'frost', world:[x,y,z], priority, partId,
 *         text, caption, tag, tagStatus, absent, hidden,
 *         sight?: () => boolean   can the point be seen from where the camera is now? }
 */
export class LabelLayer {
  constructor(parent) {
    this.el = document.createElement('div');
    this.el.className = 'scv-labels';
    parent.appendChild(this.el);
    this.items = [];
    this.nodes = new Map(); // id -> { el, box, sig, w, h, shown }
    this.shown = new Map(); // id -> boolean (after the last update)
    this._v = null;
    this._sticky = false;
  }

  /**
   * Lay the labels out from scratch at the next update. While the model is being turned, a label
   * that is showing keeps a small edge over one that is not, so labels do not flicker in and out.
   * That edge must not outlive the turn: which labels a picture shows depends on the picture alone,
   * not on the pictures that came before it.
   */
  fresh() {
    this._sticky = false;
  }

  setItems(items) {
    this.items = items;
    this._sticky = false;
    const keep = new Set();
    for (const it of items) {
      keep.add(it.id);
      let n = this.nodes.get(it.id);
      const sig = `${it.kind}|${it.caption || ''}|${it.text}|${it.tag || ''}|${it.tagStatus || ''}|${it.absent ? 1 : 0}`;
      if (!n) {
        const el = document.createElement('div');
        el.style.display = 'none';
        this.el.appendChild(el);
        n = { el, box: null, sig: '', w: 0, h: 0, shown: false };
        this.nodes.set(it.id, n);
      }
      if (n.sig !== sig) {
        n.sig = sig;
        n.el.className = `scv-label scv-${it.kind}${it.absent ? ' scv-absent' : ''}`;
        const tag = it.tag ? `<span class="scv-tag scv-st-${esc(it.tagStatus || '')}">${esc(it.tag)}</span>` : '';
        const dot = it.kind === 'dim' ? '<i class="scv-lead"></i>' : '<i class="scv-lead"></i><i class="scv-dot"></i>';
        const cap = it.caption ? `<span class="scv-cap">${esc(it.caption)}</span>` : '';
        n.el.innerHTML = `${dot}<div class="scv-box">${cap}<span class="scv-row"><span class="scv-val">${esc(it.text)}</span>${tag}</span></div>`;
        n.box = n.el.querySelector('.scv-box');
        n.lead = n.el.querySelector('.scv-lead');
        n.w = 0;
      }
      n.el.dataset.part = it.partId || '';
      n.el.dataset.id = it.id;
    }
    for (const [id, n] of this.nodes) {
      if (!keep.has(id)) {
        n.el.remove();
        this.nodes.delete(id);
        this.shown.delete(id);
      }
    }
  }

  /** The part a tapped element belongs to, or null. */
  partOf(target) {
    const el = target && target.closest ? target.closest('.scv-label') : null;
    return el && this.el.contains(el) ? { partId: el.dataset.part || null, id: el.dataset.id } : null;
  }

  /**
   * Place the labels for this camera.
   * @param {(world:number[], out:{x:number,y:number,z:number}) => boolean} project  world -> px; false = behind the camera
   * @param {number} width,height of the view in CSS px
   * @param {object} insets part of the view covered by panels
   * @param {number[]} viewDir unit vector from the point looked at to the camera (to tell which lines are seen end-on)
   * @returns {Map<string, boolean>} which labels are shown
   */
  update(project, width, height, insets = {}, viewDir = null) {
    // measure anything new (one read pass)
    const fresh = [];
    for (const it of this.items) {
      const n = this.nodes.get(it.id);
      if (n && !n.w) {
        n.el.style.display = '';
        n.el.style.visibility = 'hidden';
        fresh.push(n);
      }
    }
    for (const n of fresh) {
      n.w = n.box.offsetWidth || 1;
      n.h = n.box.offsetHeight || 1;
      n.el.style.visibility = '';
    }
    const top = (insets.top || 0) + 2;
    const left = (insets.left || 0) + 2;
    const right = width - (insets.right || 0) - 2;
    const bottom = height - (insets.bottom || 0) - 2;
    const cands = [];
    const p = { x: 0, y: 0, z: 0 };
    const sticky = this._sticky;
    this._sticky = true;
    for (const it of this.items) {
      const n = this.nodes.get(it.id);
      if (!n) continue;
      const inView = (w) => project(w, p) && !(p.x < left - 4 || p.x > right + 4 || p.y < top - 4 || p.y > bottom + 4);
      let ok = !it.hidden && inView(it.world);
      // a point that can only be seen from one side (a tag on a cut face) is asked about at each camera
      if (ok && it.sight && !it.sight()) ok = false;
      // a label that belongs to a long line (the frost line) may sit at another point of it
      if (!ok && !it.hidden && it.alts) for (let i = 0; i < it.alts.length && !ok; i++) ok = inView(it.alts[i]);
      const x = p.x;
      const y = p.y;
      const z = p.z;
      // a size whose line points at the reader (a depth seen from above, a width seen from the side)
      // is a dot on the screen: it says nothing there, so it is left out of this view
      if (ok && it.span) {
        const A = it.span[0];
        const B = it.span[1];
        const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
        const len = Math.hypot(d[0], d[1], d[2]) || 1;
        if (viewDir && Math.abs((d[0] * viewDir[0] + d[1] * viewDir[1] + d[2] * viewDir[2]) / len) > END_ON) ok = false;
        const a = { x: 0, y: 0, z: 0 };
        if (ok && project(A, a) && project(B, p) && Math.hypot(a.x - p.x, a.y - p.y) < MIN_SPAN_PX) ok = false;
      }
      if (!ok) {
        this._hide(it.id, n);
        continue;
      }
      cands.push({ it, n, x, y, pr: it.priority + (sticky && n.shown ? 4 : 0) - z * 0.001 });
    }
    cands.sort((a, b) => b.pr - a.pr);
    // a small screen holds only so many labels before it stops being a picture
    const room = Math.max(7, Math.min(26, Math.floor(((right - left) * (bottom - top)) / 26000)));
    let count = 0;
    const placed = [];
    // nothing may sit on the point of a part that is being pointed out
    for (const c of cands) if (c.it.kind === 'name' || c.it.kind === 'frost') placed.push([c.x - 5, c.y - 5, c.x + 5, c.y + 5]);
    const hit = (x0, y0, x1, y1) => {
      for (let i = 0; i < placed.length; i++) {
        const r = placed[i];
        if (x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]) return true;
      }
      return false;
    };
    for (const c of cands) {
      const { n, it } = c;
      const w = n.w;
      const h = n.h;
      const must = it.kind === 'name' || it.kind === 'frost';
      // where the box may sit relative to its point, best first; further out it gets a short leader line
      const ring = (g) => [[-w / 2, -h - g], [g, -h / 2], [-w - g, -h / 2], [-w / 2, g], [g, -h - g], [-w - g, -h - g], [g, g], [-w - g, g]];
      let tries;
      if (it.kind === 'dim') {
        tries = [[-w / 2, -h / 2], [-w / 2, -h - 6], [-w / 2, 6], [8, -h / 2], [-w - 8, -h / 2], [6, -h - 4], [-w - 6, -h - 4], [6, 4], [-w - 6, 4], [18, -h / 2], [-w - 18, -h / 2], [-w / 2, -h - 18], [-w / 2, 18], [16, -h - 12], [16, 12], [-w - 16, -h - 12], [-w - 16, 12]];
        // further out, on a thin leader line back to the middle of the dimension line
        tries = tries.concat(ring(40), ring(70), ring(104));
      } else {
        tries = ring(9).slice(0, 6).concat(ring(30));
        if (must) tries = tries.concat(ring(54), ring(80));
      }
      let done = false;
      // a label whose own point lies under a label already placed would put its dot on that label
      const dotCovered = it.kind !== 'dim' && !must && hit(c.x - 4, c.y - 4, c.x + 4, c.y + 4);
      for (const t of (count >= room && !must) || dotCovered ? [] : tries) {
        const x0 = c.x + t[0];
        const y0 = c.y + t[1];
        if (x0 < left || y0 < top || x0 + w > right || y0 + h > bottom) continue;
        if (hit(x0 - 4, y0 - 4, x0 + w + 4, y0 + h + 4)) continue;
        {
          // a leader line must not run across another label
          const nx = Math.min(Math.max(0, t[0]), t[0] + w);
          const ny = Math.min(Math.max(0, t[1]), t[1] + h);
          if (Math.hypot(nx, ny) > 14) {
            let crossed = false;
            for (const f of [0.34, 0.5, 0.67, 0.84]) {
              const lx = c.x + nx * f;
              const ly = c.y + ny * f;
              if (hit(lx - 1, ly - 1, lx + 1, ly + 1)) crossed = true;
            }
            if (crossed) continue;
          }
        }
        count++;
        placed.push([x0, y0, x0 + w, y0 + h]);
        if (it.kind !== 'dim' && !must) placed.push([c.x - 5, c.y - 5, c.x + 5, c.y + 5]);
        n.el.style.display = '';
        n.el.style.transform = `translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px)`;
        n.box.style.transform = `translate(${t[0].toFixed(1)}px,${t[1].toFixed(1)}px)`;
        if (n.lead) {
          // from the point to the nearest edge of the box
          const nx = Math.min(Math.max(0, t[0]), t[0] + w);
          const ny = Math.min(Math.max(0, t[1]), t[1] + h);
          const len = Math.hypot(nx, ny);
          if (len > 14) {
            n.lead.style.display = 'block';
            n.lead.style.width = `${len.toFixed(1)}px`;
            n.lead.style.transform = `rotate(${Math.atan2(ny, nx).toFixed(4)}rad)`;
          } else n.lead.style.display = 'none';
        }
        n.shown = true;
        this.shown.set(it.id, true);
        done = true;
        break;
      }
      if (!done) this._hide(it.id, n);
    }
    return this.shown;
  }

  _hide(id, n) {
    if (n.shown || n.el.style.display !== 'none') n.el.style.display = 'none';
    n.shown = false;
    this.shown.set(id, false);
  }

  dispose() {
    this.el.remove();
    this.nodes.clear();
  }
}
