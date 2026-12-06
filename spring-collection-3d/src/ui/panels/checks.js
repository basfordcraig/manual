// Checks: the 15 rules as a pass / fail list in plain words, the heads-up notes
// under them, and the two "right and wrong" switches. The sentences are the data
// file's templates filled with the values the kernel measured.

import { h, icon, ICONS, setKids, toggle } from '../dom.js';
import { checkLines, noteText } from '../derived.js';
import { fillText } from '../../model/index.js';

export function createChecksPanel(app) {
  const spec = app.spec;
  const defs = new Map((spec.checks || []).map((c) => [c.id, c]));
  const noteIds = new Set((spec.advisories || []).map((a) => a.id));
  const summary = h('div', { class: 'check-summary', role: 'status' });
  const list = h('ol', { class: 'check-list' });
  const notes = h('div', { class: 'notes' });
  const ditchSw = toggle({ label: 'A ditch aimed at the spring', sub: 'Wrong: runoff is led toward the spring', onchange: (on) => app.setDemo(on ? 'ditchWrong' : 'none') });
  const pipeSw = toggle({ label: 'A blocked pipe that dams the spring', sub: 'Wrong: water backs up behind the wall', onchange: (on) => app.setDemo(on ? 'pipeBlocked' : 'none') });
  const el = h(
    'div',
    { class: 'panel panel-checks' },
    summary,
    list,
    h('h3', { class: 'group-head' }, 'Heads-up'),
    h('p', { class: 'fine' }, 'Not rules. Things these numbers lead to that are worth knowing.'),
    notes,
    h('h3', { class: 'group-head' }, 'Right and wrong'),
    h('p', { class: 'fine' }, 'Two classic mistakes, shown on purpose. Switch one on to see it, and to see its check fail.'),
    ditchSw,
    pipeSw,
  );
  let open = null; // id of the check whose explanation is open
  let dirty = true; // the plan changed while the panel was not on screen
  const items = new Map(); // check id -> { li, head, body }
  const noteEls = new Map(); // note id -> element
  const scroller = () => el.parentElement;
  const shown = () => app.shell && app.shell.current === 'checks';

  /** Keep `node` where it is on screen while `change` alters the list around it. */
  function steady(node, change) {
    const sc = scroller();
    const before = node && sc ? node.getBoundingClientRect().top : 0;
    const top = sc ? sc.scrollTop : 0;
    change();
    if (!sc) return;
    if (node && node.isConnected) sc.scrollTop = top + (node.getBoundingClientRect().top - before);
    else sc.scrollTop = top;
  }
  /** Bring the whole of an opened check into view, without moving its heading off the top. */
  function reveal(item) {
    const sc = scroller();
    if (!sc || !item) return;
    const box = sc.getBoundingClientRect();
    const r = item.li.getBoundingClientRect();
    if (r.top < box.top + 4) sc.scrollTop += r.top - box.top - 4;
    else if (r.bottom > box.bottom - 8) sc.scrollTop += Math.min(r.bottom - box.bottom + 8, r.top - box.top - 4);
  }
  function setOpen(id) {
    const item = items.get(id);
    steady(item ? item.head : null, () => {
      open = open === id ? null : id;
      for (const [cid, it] of items) {
        const on = cid === open;
        it.body.hidden = !on;
        it.head.setAttribute('aria-expanded', String(on));
      }
    });
    if (open === id) reveal(item);
  }
  /** Open one check and bring it to the top of the list (the chip in My site, the summary line). */
  function goTo(id) {
    const item = items.get(id);
    const sc = scroller();
    if (!item || !sc) return;
    open = id;
    for (const [cid, it] of items) {
      const on = cid === open;
      it.body.hidden = !on;
      it.head.setAttribute('aria-expanded', String(on));
    }
    sc.scrollTop += item.li.getBoundingClientRect().top - sc.getBoundingClientRect().top - 4;
    const c = app.plan && app.plan.checks.find((x) => x.id === id);
    if (c) app.focusParts(c.parts);
  }

  /**
   * The scope line of a check, with no code names in it. The data file points to a heads-up
   * note by its id (the note "tightUnderBox"); the reader is pointed to the note itself.
   */
  function scopeLine(def, plan) {
    if (!def.scope) return null;
    const refs = [];
    const text = String(def.scope).replace(/\s*,?\s*(see )?the note "([A-Za-z]\w*)"/g, (all, see, id) => {
      if (!noteIds.has(id)) return all;
      refs.push(id);
      return `${see ? ', see' : ''} the heads-up that goes with this check`;
    });
    const live = refs.filter((id) => plan.notes.some((n) => n.id === id && n.active && n.text));
    const tail = !refs.length
      ? null
      : live.length
        ? h(
            'button',
            {
              class: 'btn btn-small',
              type: 'button',
              onclick: () => {
                const n = noteEls.get(live[0]);
                const sc = scroller();
                if (n && sc) sc.scrollTop += n.getBoundingClientRect().top - sc.getBoundingClientRect().top - 6;
              },
            },
            'Go to the heads-up',
          )
        : h('span', { class: 'fine' }, ' It does not come up with these numbers.');
    return h('p', { class: 'fine' }, text.replace(/^,\s*/, ''), live.length ? ' ' : null, tail);
  }
  /** The manual's words behind a check, each with the place it comes from, then where else to look. */
  function manualLines(def) {
    const m = def.manual;
    const out = [];
    const quoted = new Set();
    const add = (q) => {
      if (!q || !q.quote) return;
      if (q.ref) quoted.add(q.ref);
      out.push(h('p', { class: 'quote' }, `“${q.quote}”`, q.ref ? h('span', { class: 'fine' }, ` ${q.ref}`) : null));
    };
    if (m && m.quote) {
      add(m);
      for (const a of m.also || []) add(a);
    }
    // the places the data file lists for the check that no quote above already names
    const rest = String(def.manualRef || '')
      .split(';')
      .map((r) => r.trim())
      .filter((r) => r && !quoted.has(r));
    if (rest.length) out.push(h('p', { class: 'fine' }, `${out.length ? 'Also see' : 'In the manual'}: ${rest.join('; ')}.`));
    return out;
  }

  function render() {
    const plan = app.plan;
    if (!plan) return;
    dirty = false;
    const failed = plan.checks.filter((c) => !c.pass);
    const stepNote = app.step() ? h('p', { class: 'fine' }, 'The checks are for the finished system with your site values, whatever build step is on screen.') : null;
    const keep = open !== null && items.get(open) ? items.get(open).head : null;
    steady(keep, () => {
      setKids(
        summary,
        h('span', { class: `verdict ${failed.length ? 'is-fail' : 'is-pass'}` }, icon(failed.length ? ICONS.fail : ICONS.pass, 18), failed.length ? `${failed.length} of ${plan.checks.length} checks fail` : `All ${plan.checks.length} checks pass`),
        h('span', { class: 'fine' }, app.sites.isDefaults ? 'With the placeholder defaults. Placeholders are not measurements.' : `For "${app.sites.active.name}".`),
        // the failing ones are several screens down: one tap goes to each
        failed.length
          ? h(
              'div',
              { class: 'focus-row jump-row' },
              h('span', { class: 'fine' }, 'Go to:'),
              failed.map((c) => h('button', { class: 'linkchip is-fail', type: 'button', 'aria-label': `Go to check ${c.id}, which fails`, onclick: () => goTo(c.id) }, `Check ${c.id}`)),
            )
          : null,
        stepNote,
      );
      items.clear();
      setKids(
        list,
        plan.checks.map((c) => {
          const def = defs.get(c.id) || {};
          const lines = checkLines(spec, c);
          const isOpen = open === c.id;
          const body = h(
            'div',
            { class: 'check-more', hidden: !isOpen },
            def.note ? h('p', { class: 'fine' }, def.note) : null,
            scopeLine(def, plan),
            manualLines(def),
            h('div', { class: 'focus-row' }, (c.parts || []).map((id) => (app.partById.get(id) ? h('button', { class: 'linkchip', type: 'button', onclick: () => app.showInfo(id) }, app.partById.get(id).name) : null))),
          );
          const head = h(
            'button',
            {
              class: 'check-head',
              type: 'button',
              'aria-expanded': String(isOpen),
              onclick: () => {
                // opened in place: the list is not rebuilt, so it stays where the thumb left it
                setOpen(c.id);
                if (open === c.id) app.focusParts(c.parts);
              },
            },
            h('span', { class: 'check-mark' }, icon(c.pass ? ICONS.pass : ICONS.fail, 18), h('span', { class: 'check-word' }, c.pass ? 'Pass' : 'Fail')),
            h('span', { class: 'check-main' }, h('span', { class: 'check-title' }, `${c.id}. ${def.title || ''}`), lines.map((t) => h('span', { class: 'check-text' }, t))),
          );
          const li = h('li', { class: `check ${c.pass ? 'is-pass' : 'is-fail'}`, dataset: { check: String(c.id) } }, head, body);
          items.set(c.id, { li, head, body });
          return li;
        }),
      );
    });
    const active = plan.notes.filter((n) => n.active && n.text);
    noteEls.clear();
    setKids(
      notes,
      active.length
        ? active.map((n) => {
            const node = h(
              'div',
              { class: `note note-${n.level === 'warning' ? 'warning' : 'note'}` },
              h('div', { class: 'note-head' }, icon(ICONS.note, 18), h('span', { class: 'note-kind' }, n.level === 'warning' ? 'Heads-up' : 'Note'), n.check ? h('span', { class: 'fine' }, ` goes with check ${n.check}`) : null),
              h('p', { class: 'note-text' }, noteText(n)),
              n.more ? h('details', { class: 'more' }, h('summary', null, 'More'), h('p', null, fillText(n.more, n.values))) : null,
              n.question ? h('p', { class: 'fine' }, h('b', null, 'Open question: '), n.question) : null,
              n.parts && n.parts.length ? h('button', { class: 'btn btn-small', type: 'button', onclick: () => app.focusParts(n.parts) }, 'Show on the model') : null,
            );
            noteEls.set(n.id, node);
            return node;
          })
        : h('p', { class: 'fine' }, 'None with these numbers.'),
    );
    ditchSw.input.checked = app.demo === 'ditchWrong';
    pipeSw.input.checked = app.demo === 'pipeBlocked';
  }
  // Working the list out again is only worth it while it is on screen (a slider in My site
  // changes the plan many times a second).
  const changed = () => {
    if (shown()) render();
    else dirty = true;
  };
  app.on('plan', changed);
  app.on('demo', changed);
  app.on('step', changed);
  app.on('sites', changed);
  return {
    el,
    title: 'Checks',
    onShow: () => {
      if (dirty || !items.size) render();
    },
    /** opts.check: open this check and bring it to the top (from the "checks now fail" chip). */
    afterShow: (opts) => {
      if (opts && opts.check !== undefined && opts.check !== null) goTo(opts.check);
    },
  };
}
