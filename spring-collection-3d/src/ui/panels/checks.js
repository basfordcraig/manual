// Checks: the 15 rules as a pass / fail list in plain words, the heads-up notes
// under them, and the two "right and wrong" switches. The sentences are the data
// file's templates filled with the values the kernel measured.

import { h, icon, ICONS, setKids, toggle } from '../dom.js';
import { checkLines, noteText } from '../derived.js';
import { fillText } from '../../model/index.js';

export function createChecksPanel(app) {
  const spec = app.spec;
  const defs = new Map((spec.checks || []).map((c) => [c.id, c]));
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
  let open = null;

  function render() {
    const plan = app.plan;
    if (!plan) return;
    const failed = plan.checks.filter((c) => !c.pass);
    const stepNote = app.step() ? h('p', { class: 'fine' }, 'The checks are for the finished system with your site values, whatever build step is on screen.') : null;
    setKids(
      summary,
      h('span', { class: `verdict ${failed.length ? 'is-fail' : 'is-pass'}` }, icon(failed.length ? ICONS.fail : ICONS.pass, 18), failed.length ? `${failed.length} of ${plan.checks.length} checks fail` : `All ${plan.checks.length} checks pass`),
      h('span', { class: 'fine' }, app.sites.isDefaults ? 'With the placeholder defaults. Placeholders are not measurements.' : `For "${app.sites.active.name}".`),
      stepNote,
    );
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
          def.scope ? h('p', { class: 'fine' }, def.scope) : null,
          def.manual && def.manual.quote ? h('p', { class: 'quote' }, `“${def.manual.quote}”`, h('span', { class: 'fine' }, ` ${def.manualRef || def.manual.ref || ''}`)) : def.manualRef ? h('p', { class: 'fine' }, def.manualRef) : null,
          h('div', { class: 'focus-row' }, (c.parts || []).map((id) => (app.partById.get(id) ? h('button', { class: 'linkchip', type: 'button', onclick: () => app.showInfo(id) }, app.partById.get(id).name) : null))),
        );
        return h(
          'li',
          { class: `check ${c.pass ? 'is-pass' : 'is-fail'}` },
          h(
            'button',
            {
              class: 'check-head',
              type: 'button',
              'aria-expanded': String(isOpen),
              onclick: () => {
                open = isOpen ? null : c.id;
                app.focusParts(c.parts);
                render();
              },
            },
            h('span', { class: 'check-mark' }, icon(c.pass ? ICONS.pass : ICONS.fail, 18), h('span', { class: 'check-word' }, c.pass ? 'Pass' : 'Fail')),
            h('span', { class: 'check-main' }, h('span', { class: 'check-title' }, `${c.id}. ${def.title || ''}`), lines.map((t) => h('span', { class: 'check-text' }, t))),
          ),
          body,
        );
      }),
    );
    const active = plan.notes.filter((n) => n.active && n.text);
    setKids(
      notes,
      active.length
        ? active.map((n) =>
            h(
              'div',
              { class: `note note-${n.level === 'warning' ? 'warning' : 'note'}` },
              h('div', { class: 'note-head' }, icon(ICONS.note, 18), h('span', { class: 'note-kind' }, n.level === 'warning' ? 'Heads-up' : 'Note'), n.check ? h('span', { class: 'fine' }, ` goes with check ${n.check}`) : null),
              h('p', { class: 'note-text' }, noteText(n)),
              n.more ? h('details', { class: 'more' }, h('summary', null, 'More'), h('p', null, fillText(n.more, n.values))) : null,
              n.question ? h('p', { class: 'fine' }, h('b', null, 'Open question: '), n.question) : null,
              n.parts && n.parts.length ? h('button', { class: 'btn btn-small', type: 'button', onclick: () => app.focusParts(n.parts) }, 'Show on the model') : null,
            ),
          )
        : h('p', { class: 'fine' }, 'None with these numbers.'),
    );
    ditchSw.input.checked = app.demo === 'ditchWrong';
    pipeSw.input.checked = app.demo === 'pipeBlocked';
  }
  app.on('plan', render);
  app.on('demo', render);
  app.on('step', render);
  app.on('sites', render);
  return { el, title: 'Checks', onShow: render };
}
