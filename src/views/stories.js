// Guided tours: the list, and the player that moves the year and the camera.
import { picture } from './entry.js';
import { h, extLink, isQ } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t, pick, formatNumber } from '../core/i18n.js';
import { yearText } from '../text/dates.js';
import { storyIndex, story as loadStory, entry } from '../data/atlas.js';
import { speak, stopSpeaking, canSpeak } from '../ui/speech.js';
import { heading, loading, noRecords } from './common.js';

export function storiesView(descriptor, ctx) {
  const list = h('div', null, loading());
  const el = h('div', { class: 'view', testid: 'story-list' }, heading(t('menu.stories')), h('p', { class: 'view-sub' }, t('story.intro')), list);
  const ready = storyIndex().then((stories) => {
    if (!stories?.length) { list.replaceChildren(noRecords(t('story.none'))); return; }
    list.replaceChildren(h('ul', { class: 'story-list' }, stories.map((s) => h('li', { class: 'story-card' },
      h('h3', null, pick(s.title)),
      s.summary && h('p', null, pick(s.summary)),
      h('button', { type: 'button', class: 'btn is-primary is-small', testid: `story-${s.id}`, onclick: () => ctx.openStory(s.id) },
        icon('play'), h('span', null, t('story.start', { n: formatNumber(s.steps || 0) })))))));
  });
  return { el, ready };
}

export function storyPlayerView(descriptor, ctx) {
  const el = h('div', { class: 'view', testid: 'story-player' }, loading());
  let story = null;
  let index = descriptor.step || 0;
  let speaking = false;
  let alive = true;

  function entryLinks(ids) {
    const valid = (ids || []).filter(isQ);
    if (!valid.length) return null;
    const list = h('ul', { class: 'story-entries' });
    for (const id of valid) {
      const button = h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.openRecord(id, { name: button.textContent }) }, id);
      list.append(h('li', { 'data-q': id }, button));
      entry(id).then((record) => {
        button.textContent = record ? pick(record.name) : id;
        const photo = record?.image && picture(record);
        if (photo && !list.querySelector('figure')) button.after(photo);
      });
    }
    return list;
  }

  function show(next, { move = true } = {}) {
    index = Math.max(0, Math.min(story.steps.length - 1, next));
    const step = story.steps[index];
    stopSpeaking();
    ctx.updateStoryStep(index, story.steps.length);
    if (move) {
      ctx.setYear(step.y);
      // Zoom levels are written for a wide screen: a phone steps back a little to frame the same area.
      if (step.center) ctx.flyTo(step.center[0], step.center[1], step.zoom - (window.innerWidth < 820 ? 0.7 : 0));
    }
    ctx.setStoryLine(step.line || null);
    const sources = [...(step.sources || []), ...(index === story.steps.length - 1 ? story.sources || [] : [])];
    const unique = [...new Map(sources.map((s) => [s.url, s])).values()];
    const bar = h('i');
    bar.style.width = `${((index + 1) / story.steps.length) * 100}%`;
    const listen = canSpeak() && h('button', { type: 'button', class: 'btn', 'aria-label': t('action.readAloud'), testid: 'story-read', onclick: () => {
      if (speaking) return stopSpeaking();
      speaking = speak([{ text: `${pick(step.title)}.` }, { text: pick(step.text) }], () => { speaking = false; listen.replaceChildren(icon('sound')); });
      if (speaking) listen.replaceChildren(icon('stop'));
    } }, icon('sound'));
    el.replaceChildren(
      h('p', { class: 'view-sub' }, `${pick(story.title)} · ${t('story.step', { n: index + 1, total: story.steps.length })}`),
      h('div', { class: 'story-progress', 'aria-hidden': 'true' }, bar),
      h('p', { class: 'kind-chip' }, yearText(step.y)),
      heading(pick(step.title)),
      h('p', { class: 'story-text', testid: 'story-text' }, pick(step.text)),

      h('div', { class: 'source-footer' }, t('entry.sources'), ': ',
        unique.length ? unique.map((s, i) => [i ? ' · ' : '', extLink(s.url, s.name)]) : t('common.noRecords')),
      h('div', { class: 'story-nav' },
        h('button', { type: 'button', class: 'btn', disabled: index === 0, testid: 'story-prev', onclick: () => { show(index - 1); focus(); } }, icon('back'), h('span', null, t('story.previous'))),
        listen || '',
        index < story.steps.length - 1
          ? h('button', { type: 'button', class: 'btn is-primary', testid: 'story-next', onclick: () => { show(index + 1); focus(); } }, h('span', null, t('story.next')), icon('next'))
          : h('button', { type: 'button', class: 'btn is-primary', testid: 'story-end', onclick: () => ctx.openPage('stories') }, h('span', null, t('story.finish')))),
    );
    const links = entryLinks(step.entries);
    if (links) el.append(links);
    el.dataset.step = String(index + 1);
    el.parentElement?.scrollTo({ top: 0 });
  }

  function pause() {
    index = Math.min(index, story.steps.length - 1);
    stopSpeaking();
    ctx.setStoryLine(null);
    ctx.updateStoryStep(index, story.steps.length, true);
    el.replaceChildren(heading(pick(story.title)), h('p', { role: 'status' }, t('story.paused')),
      h('button', { type: 'button', class: 'btn is-primary', testid: 'resume', onclick: () => { show(index); focus(); } },
        t('story.resume', { year: yearText(story.steps[index].y) })));
  }

  function focus() { el.querySelector('h2')?.focus({ preventScroll: true }); }

  const ready = loadStory(descriptor.id).then((data) => {
    if (!alive) return;
    if (!data?.steps?.length) {
      el.replaceChildren(heading(t('menu.stories')), noRecords(t('story.missing')),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => ctx.openPage('stories') }, t('story.all'))));
      return;
    }
    story = data;
    if (descriptor.paused) pause();
    else show(index, { move: !ctx.restoring });
    if (!descriptor.paused && ctx.restoring) ctx.setYear(story.steps[index].y);
  });

  return {
    el,
    ready,
    mode: 'story',
    onYear(y) { if (alive && story && y !== story.steps[index].y) pause(); },
    destroy() { alive = false; stopSpeaking(); ctx.setStoryLine(null); },
  };
}
