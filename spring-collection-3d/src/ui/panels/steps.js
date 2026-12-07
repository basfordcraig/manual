// Steps: the manual's build, one step at a time. Stage 1 (Prepare) with the
// New York approval check comes first, before any digging is shown. All the
// words come from spec.steps (the manual's wording, short form).

import { h, icon, ICONS, setKids, statusChip } from '../dom.js';
import { NAMES } from '../labels.js';

export function createStepsPanel(app) {
  const spec = app.spec;
  const steps = app.steps;
  const stages = [];
  for (const s of steps) {
    let g = stages[stages.length - 1];
    if (!g || g.stage !== s.stage) stages.push((g = { stage: s.stage, name: s.stageName, steps: [] }));
    g.steps.push(s);
  }
  const judgmentLabel = (spec.statuses.judgment && spec.statuses.judgment.label) || 'Judgment';

  const backBtn = h('button', { class: 'btn', type: 'button', onclick: () => app.prevStep() }, icon(ICONS.back, 18), NAMES.back);
  const listBtn = h('button', { class: 'btn', type: 'button', 'aria-expanded': 'false', onclick: () => toggleList() }, icon(ICONS.list, 18), NAMES.stepList);
  const nextBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => app.nextStep() }, NAMES.next, icon(ICONS.next, 18));
  // the way out of the steps, always in reach: back to the finished system, as it was before
  const doneBtn = h('button', { class: 'btn step-exit', type: 'button', 'aria-label': 'Leave the steps and show the finished system', onclick: () => leave() }, NAMES.finishedSystem);
  const nav = h('div', { class: 'step-nav' }, backBtn, listBtn, doneBtn, nextBtn);
  function leave() {
    listOpen = false;
    listBtn.setAttribute('aria-expanded', 'false');
    app.showFinished();
  }
  const card = h('div', { class: 'step-card' });
  const list = h('div', { class: 'step-list' });
  const fixed = h('div', { class: 'panel-fixed' }, nav);
  const el = h('div', { class: 'panel panel-steps' }, card, list);
  let listOpen = false;

  function toggleList(force) {
    listOpen = typeof force === 'boolean' ? force : !listOpen;
    listBtn.setAttribute('aria-expanded', String(listOpen));
    render();
    if (listOpen) {
      const cur = list.querySelector('[aria-current="step"]');
      if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'center' });
    }
  }

  function sourceLine(step) {
    const out = [];
    if (step.judgment) out.push(statusChip('judgment', judgmentLabel, spec.statuses.judgment.description));
    else if (step.judgmentPart === 'part') out.push(statusChip('judgment', `${judgmentLabel} in part`, spec.statuses.judgment.description));
    if (step.source) out.push(h('span', { class: 'src' }, h('b', null, 'Source: '), step.source, step.sourceFor ? h('span', { class: 'src-for' }, ` (${step.sourceFor})`) : null));
    return out.length ? h('div', { class: 'step-src' }, out) : null;
  }

  function itemLine(item) {
    return h('li', null, h('b', null, `${item.name}: `), item.text, item.judgment ? [' ', statusChip('judgment', judgmentLabel)] : null, item.source ? h('span', { class: 'src-inline' }, ` ${item.source}.`) : null, item.sourceNote ? h('span', { class: 'fine block' }, item.sourceNote) : null);
  }

  function renderCard(step) {
    const group = stages.find((g) => g.stage === step.stage);
    const n = group.steps.indexOf(step) + 1;
    const kids = [];
    kids.push(h('p', { class: 'kicker' }, `Stage ${step.stage} · ${step.stageName}`, group.steps.length > 1 ? h('span', { class: 'kicker-n' }, ` · step ${n} of ${group.steps.length}`) : null));
    kids.push(h('h3', { class: 'step-name' }, step.name));
    if (step.approval) {
      kids.push(
        h('div', { class: 'callout callout-warn' }, h('p', { class: 'callout-title' }, step.approval.title), h('ul', { class: 'plain-list' }, (step.approval.items || []).map(itemLine))),
      );
    }
    kids.push(h('p', { class: 'step-text' }, step.text));
    if (step.judgmentNote) kids.push(h('p', { class: 'step-judgment' }, step.judgmentNote));
    const src = sourceLine(step);
    if (src) kids.push(src);
    if (step.sourceNote) kids.push(h('p', { class: 'fine' }, step.sourceNote));
    if (step.items) kids.push(h('details', { class: 'more' }, h('summary', null, `The ${step.items.length} steps of Stage ${step.stage}`), h('ul', { class: 'plain-list' }, step.items.map(itemLine))));
    if (step.more) kids.push(h('details', { class: 'more' }, h('summary', null, 'More from this step'), h('p', null, step.more)));
    if (step.see) kids.push(h('p', { class: 'fine' }, step.see));
    if (step.modelNote) kids.push(h('p', { class: 'model-note' }, h('b', null, 'In the model: '), step.modelNote));
    if (step.focus && step.focus.length) {
      kids.push(
        h(
          'div',
          { class: 'focus-row' },
          h('span', { class: 'fine' }, 'Highlighted:'),
          step.focus.map((id) => {
            const p = app.partById.get(id);
            return p ? h('button', { class: 'linkchip', type: 'button', onclick: () => app.showInfo(id) }, p.name) : null;
          }),
        ),
      );
    }
    setKids(card, kids);
  }

  function renderIntro() {
    setKids(
      card,
      h('p', { class: 'kicker' }, 'Showing'),
      h('h3', { class: 'step-name' }, NAMES.finishedSystem),
      h('p', { class: 'step-text' }, 'Step through the build in the manual’s order: Stage 1 (Prepare) first, then Stages 2 to 7.'),
      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => app.goStep(steps[0].id) }, `Start: ${steps[0].listLabel || steps[0].name}`),
    );
  }

  function renderList(current) {
    const kids = [];
    // first in the list, so leaving the steps never needs a scroll to the end
    kids.push(
      h(
        'button',
        { class: 'step-item step-finished', type: 'button', 'aria-current': current ? null : 'step', onclick: () => leave() },
        h('span', { class: 'step-num' }, icon(ICONS.pass, 16)),
        h('span', { class: 'step-item-name' }, NAMES.finishedSystem, current ? h('span', { class: 'fine block' }, 'Leave the steps') : null),
      ),
    );
    for (const g of stages) {
      kids.push(h('h4', { class: 'list-head' }, `Stage ${g.stage} · ${g.name}`));
      kids.push(
        h(
          'ol',
          { class: 'step-items' },
          g.steps.map((s) =>
            h(
              'li',
              null,
              h(
                'button',
                {
                  class: 'step-item',
                  type: 'button',
                  'aria-current': current && current.id === s.id ? 'step' : null,
                  onclick: () => {
                    listOpen = false;
                    listBtn.setAttribute('aria-expanded', 'false');
                    app.goStep(s.id);
                  },
                },
                h('span', { class: 'step-num' }, s.step > 0 ? String(s.step) : '•'),
                h('span', { class: 'step-item-name' }, s.name),
                s.judgment ? statusChip('judgment', judgmentLabel) : null,
              ),
            ),
          ),
        ),
      );
    }
    setKids(list, kids);
  }

  function render() {
    const step = app.step();
    const i = step ? steps.indexOf(step) : -1;
    nav.hidden = !step;
    backBtn.disabled = i <= 0;
    const last = !!step && i + 1 >= steps.length;
    nextBtn.firstChild.textContent = last ? NAMES.finishedSystem : NAMES.next;
    // on the last step Next already reads "Finished system": one button with those words, not two
    doneBtn.hidden = last;
    nav.classList.toggle('is-last', last);
    if (step) renderCard(step);
    else renderIntro();
    const showList = !step || listOpen;
    list.hidden = !showList;
    card.hidden = !!step && listOpen;
    if (showList) renderList(step);
  }

  app.on('step', () => {
    render();
    if (app.shell && app.shell.current === 'steps') el.parentElement.scrollTop = 0;
  });
  render();
  return { el, fixed, title: 'Build steps', onShow: render };
}
