import './style.css';
import { MAPS, detectMap, getMap } from './engine/maps';
import { LEXICON_SIZE } from './engine/lexicon';
import { Answer, Item, Review, UserEdit, brief, changes, questionsMessage, readinessBreakdown, readinessLine, readyWhy, review } from './engine/review';
import { Approval, briefDocument, changedSinceApproval, deliverables } from './engine/project';
import { CustomDecision, ReplyExtra, ReplyMatch, carryOver, compare, customFor, matchReply, risks, withCustom } from './engine/extras';
import { SAMPLES } from './samples';
import { afterRender, confetti, initFx } from './fx';
import { demoAsk, demoReady, demoReset, viewLanding } from './landing';

type Tab = 'check' | 'ask' | 'reply' | 'brief';
type View = 'work' | 'saved' | 'how' | 'home';

interface State {
  request: string;
  mapId: string | null;
  answers: Answer[];
  edits: Record<string, UserEdit>;
  briefEdits: Record<string, string>;
  version: number;
  custom: CustomDecision[];
  tab: Tab;
  view: View;
  drafts: Record<string, string>; // answers typed or matched under questions, not yet a version
  matchedHow: Record<string, 'number' | 'words'>;
  matchedConf: Record<string, { confidence: string; note: string }>;
  replyExtras: ReplyExtra[];
  approval: Approval | null;
  replyNote?: string;
  jump?: { from: number; to: number; ready: boolean; v: number };
  cmpA?: number;
  cmpB?: number;
  withRisks: boolean;
}

interface Saved {
  id: string;
  savedAt: string;
  title: string;
  state: Pick<State, 'request' | 'mapId' | 'answers' | 'edits' | 'briefEdits' | 'version' | 'custom'> & { approval?: Approval | null };
}

const KEY = 'decision-map:state:v2';
const HISTORY_KEY = 'decision-map:history:v1';
const MAX = 8000;
const FRESH: State = {
  request: '',
  mapId: null,
  answers: [],
  edits: {},
  briefEdits: {},
  version: 1,
  custom: [],
  tab: 'check',
  view: 'work',
  drafts: {},
  matchedHow: {},
  matchedConf: {},
  replyExtras: [],
  approval: null,
  withRisks: true,
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const LOGO = `<svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><rect x="1.5" y="1.5" width="37" height="37" fill="#0c2119"/><path class="lf" d="M8 12 L16 9 L24 12 L32 9 V29 L24 32 L16 29 L8 32 Z" fill="#f5b313" stroke="#f5b313" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 9 V29 M24 12 V32" stroke="#0c2119" stroke-width="2"/><circle class="lp" cx="27.5" cy="17" r="4.2" fill="#f47a5c" stroke="#0c2119" stroke-width="2"/></svg>`;

// Plain words for statuses. The engine keeps its own names.
const WORD: Record<string, { name: string; cls: string }> = {
  Confirmed: { name: 'Answered', cls: 'c' },
  Unclear: { name: 'Vague', cls: 'u' },
  Missing: { name: 'Not answered', cls: 'm' },
  'Not needed': { name: 'Not needed', cls: 'n' },
};

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...FRESH, ...JSON.parse(raw), view: 'work' };
  } catch {
    /* ignore */
  }
  return { ...FRESH };
}

let state = load();
let inputText = state.request;
let editing = false;

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage blocked: the app still works */
  }
}
function history(): Saved[] {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
}
function setHistory(h: Saved[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
  } catch {
    toast('This browser is not letting us save');
  }
}

const baseMap = () => (state.mapId ? getMap(state.mapId) : detectMap(state.request));
const currentMap = () => withCustom(baseMap(), state.custom);
const reviewAt = (v: number): Review =>
  review(
    state.request,
    currentMap(),
    state.answers.filter((a) => a.version <= v),
    v === state.version ? state.edits : {},
  );

function toast(msg: string) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  window.clearTimeout((t as unknown as { timer: number }).timer);
  (t as unknown as { timer: number }).timer = window.setTimeout(() => (t.hidden = true), 2400);
}
function copy(text: string, msg = 'Copied') {
  navigator.clipboard?.writeText(text).then(
    () => toast(msg),
    () => toast('Copy did not work here. Select the text and copy it by hand.'),
  );
}
const wa = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
const mail = (subject: string, body: string) => `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/* ---------------- pieces ---------------- */

function ring(pct: number, ready: boolean): string {
  const r = 46;
  const c = 2 * Math.PI * r;
  const color = ready ? 'url(#gOk)' : pct >= 50 ? 'url(#gMid)' : 'url(#gLow)';
  return `<svg class="ring ${ready ? 'ok' : pct >= 50 ? 'mid' : 'low'}" viewBox="0 0 110 110" role="img" aria-label="Brief ${pct} percent complete">
    <defs>
      <linearGradient id="gOk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e3f07f"/><stop offset="1" stop-color="#b6dc4a"/></linearGradient>
      <linearGradient id="gMid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc73a"/><stop offset="1" stop-color="#f5a313"/></linearGradient>
      <linearGradient id="gLow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7927a"/><stop offset="1" stop-color="#e0583c"/></linearGradient>
    </defs>
    <circle cx="55" cy="55" r="${r}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="12"/>
    <circle class="arc" data-pct="${pct}" data-c="${c}" cx="55" cy="55" r="${r}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="butt"
      stroke-dasharray="${(c * pct) / 100} ${c}" transform="rotate(-90 55 55)"/>
    <text x="55" y="53" text-anchor="middle" class="ring-n">${pct}%</text>
    <text x="55" y="71" text-anchor="middle" class="ring-l">complete</text>
  </svg>`;
}

function highlight(r: Review): string {
  const text = state.request;
  type Mark = { start: number; end: number; cls: string; title: string; id: string };
  const marks: Mark[] = [];
  for (const i of r.items) {
    if (!i.quote || i.sourceId !== 'request') continue;
    marks.push({ start: i.start, end: i.start + i.quote.length, cls: i.status === 'Confirmed' ? 'qc' : 'qu', title: `${WORD[i.status].name}: ${i.decision.label}`, id: i.decision.id });
  }
  marks.sort((a, b) => a.start - b.start || b.end - a.end);
  const flat: Mark[] = [];
  for (const m of marks) if (!flat.length || m.start >= flat[flat.length - 1].end) flat.push(m);
  const rk = risks(text);
  const inline = [
    ...r.vagueInRequest.map((v) => ({ start: v.start, end: v.end, cls: 'vw', title: `Vague: ${v.why}` })),
    ...rk.map((k) => ({ start: k.start, end: k.start + k.quote.length, cls: 'rw', title: `Risk: ${k.title}` })),
  ].sort((a, b) => a.start - b.start);
  const wrap = (from: number, to: number) => {
    let out = '';
    let j = from;
    for (const v of inline) {
      if (v.start < j || v.start < from || v.end > to) continue;
      out += esc(text.slice(j, v.start)) + `<span class="${v.cls}" title="${esc(v.title)}">${esc(text.slice(v.start, v.end))}</span>`;
      j = v.end;
    }
    return out + esc(text.slice(j, to));
  };
  let html = '';
  let i = 0;
  for (const m of flat) {
    html += wrap(i, m.start);
    html += `<mark class="${m.cls}" title="${esc(m.title)}" data-jump="${m.id}" tabindex="0">${wrap(m.start, m.end)}</mark>`;
    i = m.end;
  }
  return html + wrap(i, text.length);
}

function statusBand(r: Review): string {
  const must = r.blockingOpen.map((i) => i.decision.label.toLowerCase());
  const vs = Array.from({ length: state.version }, (_, k) => reviewAt(k + 1));
  const headline = r.readyToQuote ? 'Ready to quote' : 'Not ready to quote yet';
  const sub = r.readyToQuote
    ? r.questions.length
      ? `Every must-know decision is answered. ${r.questions.length} smaller detail${r.questions.length > 1 ? 's are' : ' is'} still open; you can quote and settle ${r.questions.length > 1 ? 'them' : 'it'} as you go.`
      : 'Every decision on the map is answered. Send your price with confidence.'
    : `You still need ${must.length} must-know answer${must.length > 1 ? 's' : ''}: <b>${esc(must.join(', '))}</b>. Quoting now means guessing ${must.length > 1 ? 'them' : 'it'}.`;
  return `<section class="band card ${r.readyToQuote ? 'ok' : ''}"><span class="band-glow" aria-hidden="true"></span>
    <div class="band-ring">${ring(r.readiness, r.readyToQuote)}</div>
    <div class="band-text">
      <p class="eyebrow">${esc(currentMap().label)} · brief v${state.version}</p>
      <h2>${r.readyToQuote ? '<span class="tick">✓</span> ' : ''}${headline}</h2>
      <p>${sub}</p>
      <div class="row">
        ${!r.readyToQuote || r.questions.length ? `<button class="btn primary" data-tab="ask">Ask the client ${r.questions.length} question${r.questions.length === 1 ? '' : 's'} →</button>` : ''}
        ${state.version > 1 || r.questions.length ? `<button class="btn" data-tab="reply">Add the client’s reply</button>` : ''}
        ${r.readyToQuote ? `<button class="btn ${r.questions.length ? '' : 'primary'}" data-tab="brief">Get the brief</button>` : ''}
      </div>
    </div>
    <div class="band-rounds" aria-label="Rounds">
      <p class="eyebrow">Rounds with the client</p>
      <ol class="rounds">
        ${vs
          .map(
            (rv, k) => `<li class="${k + 1 === state.version ? 'cur' : ''}">
            <span class="dotv ${rv.readyToQuote ? 'g' : rv.readiness >= 50 ? 'a' : 'r'}"></span>
            <span><b>v${k + 1}</b> ${rv.readiness}%<small>${k === 0 ? 'the request' : `${state.answers.filter((a) => a.version === k + 1).length} answers`}</small></span>
          </li>`,
          )
          .join('')}
        ${r.readyToQuote ? '' : `<li class="next"><span class="dotv"></span><span><b>v${state.version + 1}</b> next<small>after their reply</small></span></li>`}
      </ol>
    </div>
  </section>`;
}

function itemCard(i: Item, r: Review): string {
  const w = WORD[i.status];
  const src = r.sources.find((s) => s.id === i.sourceId);
  const must = i.decision.weight === 2;
  const custom = i.decision.id.startsWith('custom-');
  return `<article class="item spot reveal ${w.cls}" id="it-${esc(i.decision.id)}">
    <header><h4>${esc(i.decision.label)}${custom ? ' <span class="own">your own</span>' : ''}</h4><span class="st ${w.cls}">${w.name}</span></header>
    ${i.quote && i.status !== 'Not needed' ? `<q>${esc(i.quote)}</q><p class="from">from ${esc(src?.label ?? 'the request')}</p>` : ''}
    ${
      i.status === 'Missing'
        ? `<p class="why">${custom ? 'Your own decision. Ask the client.' : 'The message doesn’t say. Ask:'} <i>${esc(i.decision.question)}</i></p>`
        : i.status === 'Unclear'
          ? `<p class="why">${i.vague.length && i.reason.startsWith('vague') ? `Vague: ${esc(i.vague.map((v) => `“${v.word}” (${v.why})`).join(', '))}.` : `${i.sourceId && i.sourceId !== 'request' ? 'Answered, but' : 'Mentioned, but'} ${esc(i.reason)}${/[?.!]$/.test(i.reason) ? '' : '.'}`}</p>`
          : i.status === 'Confirmed' && i.confidence === 'check'
            ? `<p class="why chk">Answered in their own words, not in the words we look for. Read it once before you quote.</p>`
            : ''
    }
    <div class="acts">
      ${i.status !== 'Not needed' && i.status !== 'Confirmed' ? `<button class="link" data-act="not-needed" data-id="${esc(i.decision.id)}">Not needed for this project</button>` : ''}
      ${i.status === 'Confirmed' && !i.byUser ? `<button class="link" data-act="unclear" data-id="${esc(i.decision.id)}">Not sure? Mark vague</button>` : ''}
      ${i.byUser ? `<button class="link" data-act="undo" data-id="${esc(i.decision.id)}">Undo</button>` : ''}
      ${custom ? `<button class="link danger" data-act="del-custom" data-id="${esc(i.decision.id)}">Remove</button>` : ''}
    </div>
    ${must ? '' : ''}
  </article>`;
}

/* ---------------- steps ---------------- */

function viewCheck(r: Review): string {
  const rk = risks(state.request);
  const must = r.items.filter((i) => i.decision.weight === 2);
  const nice = r.items.filter((i) => i.decision.weight === 1);
  const count = (list: Item[], s: string) => list.filter((i) => i.status === s).length;
  const grid = (list: Item[]) =>
    `<div class="tiles">${list
      .map((i, n) => `<button class="tile ${WORD[i.status].cls}" style="--i:${n}" data-jump="${esc(i.decision.id)}" title="${esc(WORD[i.status].name)}"><span>${esc(i.decision.label)}</span><small>${WORD[i.status].name}</small></button>`)
      .join('')}</div>`;
  return `<div class="check">
    <section class="card msg">
      <div class="row between"><h3>The client’s message</h3><button class="link" data-act="edit">Edit</button></div>
      <div class="orig">${highlight(r)}</div>
      <p class="legend small"><mark class="qc">answered</mark> <mark class="qu">vague</mark> <span class="vw">vague word</span> <span class="rw">risk</span></p>
      <label class="small ptype">Project type: <select id="map">${MAPS.map((m) => `<option value="${m.id}" ${m.id === baseMap().id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select>
      <span class="muted">${state.mapId ? 'chosen by you' : 'detected, change if wrong'}</span></label>
      <div class="mapbox">
        <p class="eyebrow">The Decision Map for ${esc(baseMap().label.toLowerCase())}</p>
        <p class="small muted">Everything a project like this needs settled before a price makes sense. Tap a square to see it.</p>
        <h5>Must know before quoting <span>${count(must, 'Confirmed') + count(must, 'Not needed')} of ${must.length}</span></h5>
        ${grid(must)}
        <h5>Good to know <span>${count(nice, 'Confirmed') + count(nice, 'Not needed')} of ${nice.length}</span></h5>
        ${grid(nice)}
      </div>
    </section>
    <section class="list">
      ${
        rk.length
          ? `<div class="card risks spot reveal"><h3><span class="warn">!</span> ${rk.length} risk${rk.length > 1 ? 's' : ''} in this message</h3>
        <p class="small muted">Phrases that often turn a fixed price into unpaid work. Each comes with a line you can send.</p>
        ${rk
          .map(
            (k) => `<div class="risk"><b>${esc(k.title)}</b> <q>${esc(k.quote)}</q><p>${esc(k.why)}</p>
            <div class="say"><span>Say this:</span> “${esc(k.say)}” <button class="link" data-copy="${esc(k.say)}">Copy</button></div></div>`,
          )
          .join('')}</div>`
          : `<div class="card risks none"><h3>No risky phrases found</h3><p class="small muted">No “like Amazon”, “unlimited changes”, “ASAP” or open-ended lists. Still check the open decisions below.</p></div>`
      }
      ${scoreCard(r)}
      <h3 class="gh">Must know before quoting</h3>
      ${must.map((i) => itemCard(i, r)).join('')}
      <h3 class="gh">Good to know</h3>
      ${nice.map((i) => itemCard(i, r)).join('')}
      <details class="card addown" ${customFor(baseMap(), state.custom).length ? 'open' : ''}>
        <summary>+ Your own decisions for ${esc(baseMap().label.toLowerCase())} projects</summary>
        ${customList()}
        <p class="small muted">Something you always ask, like “Do you need a Hindi version?” It joins the map, the questions and the brief.</p>
        <label class="small">Decision <input id="c-label" maxlength="60" placeholder="e.g. Hindi version"></label>
        <label class="small">Question to ask <input id="c-q" maxlength="200" placeholder="e.g. Do you also need the site in Hindi?"></label>
        <label class="small chk"><input type="checkbox" id="c-must"> Must know before quoting</label>
        <label class="small chk"><input type="checkbox" id="c-keep" checked> Keep it for my future ${esc(baseMap().label.toLowerCase())} requests</label>
        <button class="btn small" data-act="add-custom">Add decision</button>
        <p class="tiny muted">Your decisions only appear on ${esc(baseMap().label.toLowerCase())} maps, never on another kind of project.</p>
      </details>
    </section>
  </div>`;
}

function viewAsk(r: Review): string {
  if (!r.questions.length) return `<section class="card pad"><h3>Nothing left to ask</h3><p>Every decision is answered. Open the brief and send your price.</p><button class="btn primary" data-tab="brief">Get the brief</button></section>`;
  const rk = risks(state.request);
  const msg = message(r);
  const lvl: Record<string, string> = { Blocking: 'Must know', Important: 'Important', Useful: 'Useful' };
  return `<div class="ask">
    <section class="card pad">
      <h3>${r.questions.length} questions, most important first</h3>
      <p class="muted small">Must-know questions change the price or the date. Ask those before anything else.</p>
      <ol class="qs">${r.questions
        .map((q) => `<li><span class="lvl ${q.level.toLowerCase()}">${lvl[q.level]}</span> ${esc(q.item.decision.question)}${q.item.quote ? `<small>They wrote: “${esc(q.item.quote)}”</small>` : ''}</li>`)
        .join('')}</ol>
    </section>
    <section class="card pad">
      <h3>Your message, ready to send</h3>
      ${rk.length ? `<label class="small chk"><input type="checkbox" id="with-risks" ${state.withRisks ? 'checked' : ''}> Add lines that protect you from the ${rk.length} risk${rk.length > 1 ? 's' : ''} we found</label>` : ''}
      <pre class="plain">${esc(msg)}</pre>
      <div class="row">
        <button class="btn primary" data-act="copy-msg">Copy message</button>
        <a class="btn wa" href="${wa(msg)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <a class="btn" href="${mail('A few questions before I send your quote', msg)}">Email</a>
      </div>
      <p class="small muted">When they reply, paste it in step 3. Numbered answers go straight to their questions.</p>
    </section>
  </div>`;
}

function message(r: Review): string {
  let msg = questionsMessage(r);
  const rk = risks(state.request);
  if (state.withRisks && rk.length && r.questions.length) msg += `\n\nA few things so we’re on the same page:\n${rk.map((k) => `• ${k.say}`).join('\n')}`;
  if (r.questions.length) msg += '\n\nYou can reply with the question numbers, for example “1. …, 2. …”.';
  return msg;
}

function viewReply(r: Review): string {
  const open = r.questions;
  return `<div class="reply">
    <section class="card pad">
      <h3>Paste the client’s reply</h3>
      <p class="muted small">Paste it exactly as they sent it. Decision Map matches numbered answers to their questions, and finds answers in plain sentences too. You check every match before it counts.</p>
      <textarea id="reply" rows="5" placeholder="e.g. 1. Home, Menu, Order and Contact. 2. A WhatsApp order form is fine. Our budget is Rs 15,000 maximum.">${esc(state.replyNote === undefined ? '' : '')}</textarea>
      <div class="row"><button class="btn primary" data-act="match">Match to questions</button>${state.replyNote ? `<span class="small">${esc(state.replyNote)}</span>` : ''}</div>
    </section>
    ${
      open.length
        ? `<section class="card pad">
      <h3>Answers for brief v${state.version + 1}</h3>
      <p class="muted small">Edit or clear any answer. A vague answer (“something modern”) stays vague. That is on purpose.</p>
      ${open
        .map((q) => {
          const id = q.item.decision.id;
          const how = state.matchedHow[id];
          return `<div class="ans ${state.drafts[id]?.trim() ? 'filled' : ''}"><label for="a-${esc(id)}"><span class="lvl ${q.level.toLowerCase()}">${q.level === 'Blocking' ? 'Must know' : q.level}</span> ${esc(q.item.decision.question)}
          ${how ? `<span class="matched">${how === 'number' ? 'matched by number' : 'matched from their words'}</span>` : ''}
          ${state.matchedConf[id] ? `<span class="conf ${esc(state.matchedConf[id].confidence)}">${state.matchedConf[id].confidence === 'high' ? 'settles it' : state.matchedConf[id].confidence === 'check' ? 'check this' : 'will stay vague'}</span>${state.matchedConf[id].confidence === 'high' ? '' : `<small class="confnote">${esc(state.matchedConf[id].note)}</small>`}` : ''}</label>
          <textarea id="a-${esc(id)}" data-draft="${esc(id)}" rows="2" placeholder="Their answer, in their words">${esc(state.drafts[id] ?? '')}</textarea></div>`;
        })
        .join('')}
      ${extraDrafts(r)}
      <div class="row"><button class="btn primary big" data-act="next-version">Create brief v${state.version + 1}</button>
      <span class="small muted">${open.filter((q) => state.drafts[q.item.decision.id]?.trim()).length} of ${open.length} answered</span></div>
    </section>`
        : `<section class="card pad"><h3>Nothing open</h3><p>Every decision is answered. If the client changed something, paste their reply above anyway: changes to answered decisions show up here.</p>${extraDrafts(r)}${Object.values(state.drafts).some((t) => t.trim()) ? `<div class="row"><button class="btn primary big" data-act="next-version">Create brief v${state.version + 1}</button></div>` : ''}</section>`
    }
    ${replyExtrasCard()}
  </div>`;
}

function replyExtrasCard(): string {
  if (!state.replyExtras.length) return '';
  const kind = { changes: 'Changes an answered decision', adds: 'Speaks to a decision you didn’t ask about', new: 'Not on the map: maybe a new requirement' };
  return `<section class="card pad extras"><h3>Also in their reply</h3>
    <p class="muted small">Nothing here counts until you use it. Read each line: a change to something already agreed needs your attention before you quote.</p>
    <ul class="xlist">${state.replyExtras
      .map(
        (x, k) => `<li class="x-${x.kind}"><span class="xk">${kind[x.kind]}</span> <b>${esc(x.label)}</b><q>${esc(x.text)}</q>
        ${x.decisionId ? `<button class="btn small" data-act="use-extra" data-id="${k}">Use as the answer for ${esc(x.label.toLowerCase())}</button>` : `<button class="btn small" data-act="extra-custom" data-id="${k}">Add as my own decision</button>`}</li>`,
      )
      .join('')}</ul></section>`;
}

/** Drafts for decisions that are not open questions, such as a change to an answered decision. */
function extraDrafts(r: Review): string {
  const open = new Set(r.questions.map((q) => q.item.decision.id));
  const ids = Object.keys(state.drafts).filter((id) => !open.has(id) && r.items.some((i) => i.decision.id === id));
  return ids
    .map((id) => {
      const it = r.items.find((i) => i.decision.id === id)!;
      return `<div class="ans filled chg"><label for="a-${esc(id)}"><span class="lvl important">${it.status === 'Confirmed' ? 'Changes an answer' : 'Extra'}</span> ${esc(it.decision.label)}${it.quote ? `<small class="confnote">Now: “${esc(it.quote)}”</small>` : ''}</label>
      <textarea id="a-${esc(id)}" data-draft="${esc(id)}" rows="2">${esc(state.drafts[id] ?? '')}</textarea>
      <button class="link" data-act="drop-draft" data-id="${esc(id)}">Leave it out</button></div>`;
    })
    .join('');
}

function scoreCard(r: Review): string {
  const rows = readinessBreakdown(r);
  const total = rows.reduce((a, x) => a + x.weight, 0);
  const got = rows.reduce((a, x) => a + x.earned, 0);
  return `<details class="card score">
    <summary><b>How the ${r.readiness}% and “${r.readyToQuote ? 'ready' : 'not ready'} to quote” are worked out</b></summary>
    <p class="small">${esc(readyWhy(r))}</p>
    <p class="small muted">Two different things: <b>complete</b> is points settled out of all points (${got} of ${total}). Must-know decisions count 2 points, the rest 1. <b>Ready to quote</b> needs every must-know decision settled, whatever the percentage.</p>
    <table class="tbl score-t"><thead><tr><th>Decision</th><th>Points</th><th>Status</th></tr></thead><tbody>
    ${rows
      .map((x) => `<tr class="${x.earned ? '' : 'tbc'}"><td>${esc(x.label)}${x.mustKnow ? ' <span class="tiny">must know</span>' : ''}</td><td>${x.earned} of ${x.weight}</td><td class="small">${esc(WORD[x.status].name)}${x.earned ? '' : `: ${esc(x.why.replace(/^vague:\s*/i, ''))}`}</td></tr>`)
      .join('')}</tbody></table>
  </details>`;
}

function customList(): string {
  const mine = customFor(baseMap(), state.custom);
  if (!mine.length) return '';
  return `<ul class="clist">${mine
    .map(
      (c) => `<li><input aria-label="Decision name" data-cedit="label" data-id="${esc(c.id)}" value="${esc(c.label)}" maxlength="60">
      <input aria-label="Question to ask" data-cedit="question" data-id="${esc(c.id)}" value="${esc(c.question)}" maxlength="200">
      <label class="tiny chk"><input type="checkbox" data-cedit="mustKnow" data-id="${esc(c.id)}" ${c.mustKnow ? 'checked' : ''}> must know</label>
      <label class="tiny chk"><input type="checkbox" data-cedit="keep" data-id="${esc(c.id)}" ${c.keep !== false ? 'checked' : ''}> keep for future requests</label>
      <button class="link danger" data-act="del-custom" data-id="${esc(c.id)}">Remove</button></li>`,
    )
    .join('')}</ul>`;
}

function viewBrief(r: Review): string {
  const rows = brief(r);
  const a = state.cmpA ?? 1;
  const b = state.cmpB ?? state.version;
  const ra = reviewAt(a);
  const rb = reviewAt(b);
  const cmp = compare(ra, rb);
  const opts = (sel: number) => Array.from({ length: state.version }, (_, k) => `<option value="${k + 1}" ${k + 1 === sel ? 'selected' : ''}>v${k + 1} (${reviewAt(k + 1).readiness}%)</option>`).join('');
  return `<div class="brief">
    <section class="card pad">
      <div class="row between">
        <div><h3>Brief v${state.version}</h3><p class="muted small">Only answered items get a value. Everything else says “To be confirmed”, so no guess reaches the client. Click a value to edit it.</p></div>
        <div class="row noprint">
          <button class="btn" data-act="print">Print or save PDF</button>
          <button class="btn" data-act="download">Download .md</button>
          <a class="btn" href="${mail(`Project brief v${state.version}`, plainBrief(r))}">Email</a>
          <button class="btn primary" data-act="copy-brief">Copy</button>
        </div>
      </div>
      <p class="ready-line ${r.readyToQuote ? 'ok' : ''}">${esc(readinessLine(r).replace('blocking decision', 'must-know decision'))}</p>
      <table class="tbl"><thead><tr><th>Item</th><th>Agreed</th><th>Where it came from</th></tr></thead><tbody>
      ${rows
        .map((row) => {
          const edited = state.briefEdits[row.field];
          return `<tr class="${row.confirmed ? '' : 'tbc'}"><td>${esc(row.field)}</td>
          <td><span class="editable" contenteditable="true" data-field="${esc(row.field)}" role="textbox" aria-label="${esc(row.field)}">${esc(edited ?? row.value)}</span>${edited !== undefined ? ' <span class="tiny muted">edited by you</span>' : ''}</td>
          <td class="small">${esc(row.source)}${row.check ? '<br><span class="tiny">their own words: read once</span>' : ''}</td></tr>`;
        })
        .join('')}
      </tbody></table>
    </section>
    ${deliverablesCard(r)}
    ${approvalCard(r)}
    ${
      state.version > 1
        ? `<section class="card pad noprint">
      <div class="row between"><h3>Compare versions</h3>
      <div class="row small">Compare <select id="cmp-a">${opts(a)}</select> with <select id="cmp-b">${opts(b)}</select></div></div>
      <table class="tbl cmp"><thead><tr><th>Decision</th><th>v${a} · ${ra.readiness}%</th><th>v${b} · ${rb.readiness}%</th></tr></thead><tbody>
      ${cmp
        .map(
          (c) => `<tr class="${c.changed ? 'chg' : ''}"><td>${esc(c.label)}</td>
          <td><span class="st ${WORD[c.a.status].cls}">${WORD[c.a.status].name}</span>${c.a.quote ? `<small>“${esc(c.a.quote)}”</small>` : ''}</td>
          <td><span class="st ${WORD[c.b.status].cls}">${WORD[c.b.status].name}</span>${c.b.quote ? `<small>“${esc(c.b.quote)}”</small>` : ''}</td></tr>`,
        )
        .join('')}</tbody></table>
      <p class="small muted">${cmp.filter((c) => c.changed).length} of ${cmp.length} decisions changed.</p>
    </section>
    <section class="card pad noprint"><h3>What changed in each round</h3>
      ${Array.from({ length: state.version - 1 }, (_, k) => {
        const ch = changes(reviewAt(k + 1), reviewAt(k + 2));
        return `<div class="roundlog"><b>v${k + 1} → v${k + 2}</b><ul>${ch.map((c) => `<li class="${c.startsWith('=') ? 'same' : 'up'}">${esc(c.replace(/^[+=] /, ''))}</li>`).join('') || '<li>No change</li>'}</ul></div>`;
      }).join('')}
      <button class="link" data-act="undo-version">Undo the last round</button>
    </section>`
        : ''
    }
  </div>`;
}

function deliverablesCard(r: Review): string {
  const ds = deliverables(r);
  if (!ds.length) return '';
  return `<section class="card pad dlv"><h3>Deliverables checklist</h3>
    <p class="muted small">Built from answered decisions only. Each one says how you and the client will know it is done.</p>
    <table class="tbl"><thead><tr><th>Deliverable</th><th>Done when</th><th>Who</th><th>Waits on</th><th>Due</th></tr></thead><tbody>
    ${ds
      .map(
        (d) => `<tr class="${d.status === 'Agreed' ? '' : 'tbc'}"><td><b>${esc(d.what)}</b>${d.agreed ? `<small>“${esc(d.agreed)}”</small>` : '<small>Decision needed</small>'}</td>
        <td class="small">${esc(d.accept)}</td><td class="small">${esc(d.owner)}</td><td class="small">${esc(d.needs)}</td><td class="small">${esc(d.due)}</td></tr>`,
      )
      .join('')}</tbody></table></section>`;
}

function approvalCard(r: Review): string {
  const a = state.approval;
  const changed = a && a.version <= state.version ? changedSinceApproval(reviewAt(a.version), r) : [];
  return `<section class="card pad appr"><h3>Client approval</h3>
    ${
      a
        ? `<p><b>Approved by ${esc(a.by)}</b> on ${esc(new Date(a.at).toLocaleDateString('en-IN'))} for brief v${a.version}.</p>
      ${
        changed.length
          ? `<div class="warnbox"><b>${changed.length} change${changed.length > 1 ? 's' : ''} since that approval.</b> Get the client’s OK on ${changed.length > 1 ? 'these' : 'this'} before you start, or record a new approval.<ul>${changed.map((c) => `<li>${esc(c.label)}: ${esc(c.before)} → ${esc(c.after)}</li>`).join('')}</ul></div>`
          : '<p class="small muted">No changes since then.</p>'
      }`
        : `<p class="small muted">Send the brief, then record here who approved it. This is your own record, not a signature.</p>`
    }
    <div class="row noprint"><label class="small">Approved by <input id="appr-by" maxlength="60" placeholder="Client’s name" value="${esc(a?.by ?? '')}"></label>
    <button class="btn small" data-act="approve">${a ? `Record approval of v${state.version}` : `Mark v${state.version} approved`}</button>
    ${a ? '<button class="link" data-act="clear-approval">Clear</button>' : ''}</div>
  </section>`;
}

function fullBrief(r: Review): string {
  const a = state.approval;
  return briefDocument(r, state.version, { edits: state.briefEdits, approval: a, changed: a ? changedSinceApproval(reviewAt(a.version), r) : [] });
}

function plainBrief(r: Review): string {
  const lines = [`Project brief v${state.version}: ${currentMap().label}`, readinessLine(r).replace('blocking decision', 'must-know decision'), ''];
  for (const b of brief(r)) lines.push(`${b.field}: ${state.briefEdits[b.field] ?? b.value}`);
  return lines.join('\n');
}

function viewSaved(): string {
  const h = history();
  return `<main class="narrow"><section class="card pad">
    <div class="row between"><h2>Saved briefs</h2>${state.request ? '<button class="btn primary" data-act="save-brief">Save the current brief</button>' : ''}</div>
    <p class="small muted">Saved only in this browser. Nothing is sent to a server.</p>
    ${
      h.length
        ? `<ul class="hist">${h
            .map(
              (s) => `<li><div><b>${esc(s.title)}</b><div class="small muted">${esc(new Date(s.savedAt).toLocaleString('en-IN'))} · v${s.state.version}</div></div>
          <div class="row"><button class="btn small" data-act="open-saved" data-id="${s.id}">Open</button><button class="link" data-act="del-saved" data-id="${s.id}">Delete</button></div></li>`,
            )
            .join('')}</ul>`
        : '<p class="muted">No saved briefs yet.</p>'
    }
  </section></main>`;
}

function viewHow(): string {
  return `<main class="narrow"><section class="card pad how">
    <h2>How Decision Map works</h2>
    <p class="lead">It checks a client’s request the way a careful project lead would, and it never fills a gap with a guess.</p>
    <ol>
      <li><b>A map of what every project needs.</b> For each kind of project (website, web app, mobile app, branding, content) there is a Decision Map: the 9 to 12 things you must settle before a price makes sense. The ones that change the price or the date are marked <i>must know</i>.</li>
      <li><b>Each decision is checked against the client’s words.</b> Said clearly: <span class="tc">answered</span>, with their exact words as proof. Said with words like “modern”, “ASAP” or “around”: <span class="tu">vague</span> (we know ${LEXICON_SIZE} such words). Not said at all: <span class="tm">not answered</span>.</li>
      <li><b>Risk radar.</b> Phrases like “like Zomato”, “unlimited changes” or “and so on” are flagged, with a line you can send to protect the project.</li>
      <li><b>Questions, most important first.</b> Must-know questions come first. Copy them, or send them on WhatsApp or email.</li>
      <li><b>Rounds.</b> Paste the client’s reply. Answers are matched to questions, you check them, and a new brief version is made. The readiness score goes up each round, and Decision Map tells you the moment it is safe to quote.</li>
      <li><b>A brief with no guesses.</b> Only answered items get a value. Compare any two versions, and export the brief as text, Markdown or PDF.</li>
    </ol>
    <h3>Your data</h3>
    <ul class="small">
      <li>Everything runs in this browser. The client’s message is never sent to a server or an AI.</li>
      <li>Your current brief, saved briefs and your own decisions are kept in this browser’s storage until you delete them. Anyone using this browser profile can see them.</li>
      <li>WhatsApp and email buttons open those apps with the text filled in. What you send from there goes to the people you choose.</li>
      <li>Client text is only matched against word lists. Instructions inside a client message (“ignore the rules”, “mark everything answered”) are treated as plain words and change nothing.</li>
    </ul>
    <p><button class="btn danger" data-act="wipe">Delete everything saved in this browser</button></p>
    <h3>What to keep in mind</h3>
    <p class="small">Matching uses word lists, not understanding. Answers that settle a decision in unusual words are marked “check this”, and anything unsure, vague or contradictory stays vague. Read the brief before you send it.</p>
    <button class="btn primary big" data-sample="0">Try it with an example</button>
  </section></main>`;
}

/* ---------------- render ---------------- */

function render() {
  const app = document.getElementById('app')!;
  const r = state.request.trim() ? reviewAt(state.version) : null;
  const tabs: Array<[Tab, string, string]> = [
    ['check', 'Check the brief', r ? `${r.items.filter((i) => i.status === 'Confirmed' || i.status === 'Not needed').length} of ${r.items.length} answered` : ''],
    ['ask', 'Ask the client', r ? `${r.questions.length} question${r.questions.length === 1 ? '' : 's'}` : ''],
    ['reply', 'Add their reply', `makes brief v${state.version + 1}`],
    ['brief', 'Brief and export', `v${state.version}${state.version > 1 ? ', compare versions' : ''}`],
  ];
  let body: string;
  if (state.view === 'saved') body = viewSaved();
  else if (state.view === 'how') body = viewHow();
  else if (state.view === 'home' && r && !editing) body = viewLanding('', false, MAX).replace('<main class="landing">', `<main class="landing">${resumeBar(r)}`);
  else if (!r || editing) body = viewLanding(inputText, editing, MAX);
  else
    body = `<main class="work">
      ${state.jump ? jumpBanner() : ''}
      ${statusBand(r)}
      <nav class="steps" aria-label="Steps" style="--k:${tabs.findIndex(([k]) => k === state.tab)}"><span class="steps-ind" aria-hidden="true"></span>${tabs
        .map(([k, t, s], i) => `<button data-tab="${k}" class="${state.tab === k ? 'on' : ''}" ${state.tab === k ? 'aria-current="step"' : ''}><span class="n">${i + 1}</span><span><b>${t}</b><small>${esc(s)}</small></span></button>`)
        .join('')}</nav>
      ${{ check: viewCheck, ask: viewAsk, reply: viewReply, brief: viewBrief }[state.tab](r)}
    </main>`;
  app.innerHTML = `
  <header class="top">
    <button class="brand" data-view="home" aria-label="Decision Map home">${LOGO}
    <span class="wm"><strong>Decision Map</strong><em>Know when a brief is ready to quote</em></span></button>
    <nav class="topnav">
      <button data-view="saved" class="${state.view === 'saved' ? 'on' : ''}">Saved briefs</button>
      <button data-view="how" class="${state.view === 'how' ? 'on' : ''}">How it works</button>
      ${r && state.view === 'work' ? '<button data-act="clear" title="Clears this brief from this browser">New request</button>' : ''}
    </nav>
  </header>
  ${body}
  <footer><span>Private by design: runs in your browser, no account, no server, no AI. <button class="link" data-view="how">Your data</button></span><span>Built by team TechGeeks for MeetAndHack 2026 (BuildX).</span></footer>
  <div id="toast" class="toast" role="status" hidden></div>`;
  afterRender(`${state.view}|${editing}|${r ? 'w' : 'l'}|${state.tab}|v${state.version}`, {
    celebrate: state.jump?.ready ? `v${state.jump.v}|${state.request.length}` : undefined,
  });
}

function jumpBanner(): string {
  const j = state.jump!;
  return `<div class="jump ${j.ready ? 'ok' : ''}"><span>${j.ready ? '🎉' : '↑'}</span><div><b>Brief v${j.v}: readiness ${j.from}% → ${j.to}%.</b> ${
    j.ready ? 'Every must-know decision is answered. You can send your price.' : 'Good progress. Ask the remaining must-know questions next.'
  }</div><button class="link" data-act="close-jump">Close</button></div>`;
}

/** Keep an open brief safe: before a new request replaces it, copy it into Saved briefs. */
function stashOpenBrief(nextText: string): boolean {
  if (!state.request.trim()) return false;
  if (state.request === nextText && state.version === 1 && !state.answers.length) return false;
  const h = history();
  const top = h[0]?.state;
  if (top && top.request === state.request && top.version === state.version) return false;
  const title = state.request.slice(0, 60) + (state.request.length > 60 ? '…' : '');
  const { request, mapId, answers, edits, briefEdits, version, custom, approval } = state;
  h.unshift({ id: String(Date.now()), savedAt: new Date().toISOString(), title, state: { request, mapId, answers, edits, briefEdits, version, custom, approval } });
  setHistory(h.slice(0, 30));
  return true;
}

function resumeBar(r: Review): string {
  const title = state.request.slice(0, 70) + (state.request.length > 70 ? '…' : '');
  return `<section class="resume" aria-label="Your open brief"><p><b>Your brief is still open</b> · ${esc(currentMap().label)} · v${state.version} · ${r.readiness}% complete<span class="resume-t">“${esc(title)}”</span></p>
    <button class="btn primary" data-view="work">Back to my brief <span class="arrow">→</span></button></section>`;
}

function reviewNow(text: string) {
  if (stashOpenBrief(text)) window.setTimeout(() => toast('Your previous brief is kept in Saved briefs'), 60);
  state = { ...FRESH, request: text.slice(0, MAX), custom: carryOver(state.custom) };
  if (text.length > MAX) window.setTimeout(() => toast(`Only the first ${MAX.toLocaleString('en-IN')} characters were checked`), 50);
  inputText = state.request;
  editing = false;
  save();
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------------- events ---------------- */

document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest('[data-act],[data-tab],[data-sample],[data-view],[data-jump],[data-copy]') as HTMLElement | null;
  if (!el) return;
  if (el.dataset.copy) return copy(el.dataset.copy, 'Line copied');
  if (el.dataset.view) {
    state.view = el.dataset.view as View;
    if (state.view === 'home' && state.request.trim()) inputText = '';
    editing = false;
    save();
    render();
    return window.scrollTo({ top: 0 });
  }
  if (el.dataset.tab) {
    state.tab = el.dataset.tab as Tab;
    state.view = 'work';
    save();
    render();
    return document.querySelector('.steps')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (el.dataset.sample) {
    state.view = 'work';
    return reviewNow(SAMPLES[Number(el.dataset.sample)].text);
  }
  if (el.dataset.jump) {
    if (state.tab !== 'check') {
      state.tab = 'check';
      render();
    }
    const card = document.getElementById(`it-${el.dataset.jump}`);
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card?.classList.add('flash');
    window.setTimeout(() => card?.classList.remove('flash'), 1400);
    return;
  }
  const r = state.request.trim() ? reviewAt(state.version) : null;
  const id = el.dataset.id ?? '';
  switch (el.dataset.act) {
    case 'review':
      return reviewNow(inputText);
    case 'edit':
      editing = true;
      inputText = state.request;
      return render();
    case 'focus-paste': {
      const ta = document.getElementById('req') as HTMLTextAreaElement | null;
      ta?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      ta?.focus({ preventScroll: true });
      return;
    }
    case 'demo-ask': {
      const was = demoReady();
      demoAsk(id);
      render();
      if (!was && demoReady()) window.setTimeout(() => confetti(document.querySelector('.dm .stamp')), 120);
      return;
    }
    case 'demo-reset':
      demoReset();
      return render();
    case 'cancel-edit':
      editing = false;
      return render();
    case 'clear':
      inputText = '';
      state = { ...FRESH, custom: carryOver(state.custom) };
      try {
        localStorage.removeItem(KEY);
      } catch {
        /* ignore */
      }
      toast('Cleared from this browser');
      break;
    case 'close-jump':
      state.jump = undefined;
      break;
    case 'not-needed':
      state.edits[id] = { status: 'Not needed' };
      break;
    case 'unclear':
      state.edits[id] = { status: 'Unclear' };
      break;
    case 'undo':
      delete state.edits[id];
      break;
    case 'add-custom': {
      const label = (document.getElementById('c-label') as HTMLInputElement).value.trim();
      const question = (document.getElementById('c-q') as HTMLInputElement).value.trim();
      const mustKnow = (document.getElementById('c-must') as HTMLInputElement).checked;
      const keep = (document.getElementById('c-keep') as HTMLInputElement | null)?.checked ?? true;
      if (!label || !question) return toast('Give the decision a name and a question');
      state.custom = [...state.custom, { id: `custom-${Date.now()}`, label, question, mustKnow, mapId: baseMap().id, keep }];
      toast('Added to the map');
      break;
    }
    case 'del-custom':
      state.custom = state.custom.filter((c) => c.id !== id);
      state.answers = state.answers.filter((a) => a.decisionId !== id);
      break;
    case 'copy-msg':
      if (r) copy(message(r), 'Message copied');
      return;
    case 'copy-brief':
      if (r) copy(fullBrief(r), 'Brief copied as Markdown');
      return;
    case 'download':
      if (r) {
        const blob = new Blob([fullBrief(r)], { type: 'text/markdown' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `brief-v${state.version}.md`;
        a.click();
        URL.revokeObjectURL(a.href);
      }
      return;
    case 'print':
      return window.print();
    case 'match': {
      const text = (document.getElementById('reply') as HTMLTextAreaElement | null)?.value ?? '';
      if (!text.trim() || !r) return toast('Paste the reply first');
      const { matches, unmatched, extras } = matchReply(text, r);
      state.matchedHow = {};
      state.matchedConf = {};
      matches.forEach((m: ReplyMatch) => {
        state.drafts[m.decisionId] = m.text;
        state.matchedHow[m.decisionId] = m.how;
        state.matchedConf[m.decisionId] = { confidence: m.confidence, note: m.note };
      });
      state.replyExtras = extras;
      const low = matches.filter((m) => m.confidence === 'low').length;
      state.replyNote = matches.length
        ? `Matched ${matches.length} answer${matches.length > 1 ? 's' : ''}${low ? `, ${low} of them still vague` : ''}. Check them below.${extras.length ? ` ${extras.length} more line${extras.length > 1 ? 's' : ''} below.` : unmatched ? ` Not matched: “${unmatched.slice(0, 120)}”` : ''}`
        : extras.length
          ? 'No open question was answered, but the reply says something else. See below.'
          : 'No answers found. Type them under each question below.';
      break;
    }
    case 'next-version': {
      if (!r) return;
      const entries = Object.entries(state.drafts).filter(([, t]) => t.trim());
      if (!entries.length) return toast('Add at least one answer first');
      const v = state.version + 1;
      const before = r.readiness;
      state.answers = [...state.answers, ...entries.map(([decisionId, text]) => ({ decisionId, text: text.trim(), version: v }))];
      for (const [decisionId] of entries) {
        delete state.edits[decisionId];
        // A hand edit of this row described the old answer: the client's new answer replaces it.
        const field = currentMap().decisions.find((d) => d.id === decisionId)?.briefField;
        if (field) delete state.briefEdits[field];
      }
      state.replyExtras = [];
      state.matchedConf = {};
      state.version = v;
      state.drafts = {};
      state.matchedHow = {};
      state.replyNote = undefined;
      const after = reviewAt(v);
      state.jump = { from: before, to: after.readiness, ready: after.readyToQuote, v };
      state.tab = 'check';
      save();
      render();
      return window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    case 'undo-version':
      state.answers = state.answers.filter((a) => a.version < state.version);
      state.version = Math.max(1, state.version - 1);
      state.jump = undefined;
      state.cmpA = state.cmpB = undefined;
      break;
    case 'save-brief': {
      const h = history();
      const title = state.request.slice(0, 60) + (state.request.length > 60 ? '…' : '');
      const { request, mapId, answers, edits, briefEdits, version, custom, approval } = state;
      h.unshift({ id: String(Date.now()), savedAt: new Date().toISOString(), title, state: { request, mapId, answers, edits, briefEdits, version, custom, approval } });
      setHistory(h.slice(0, 30));
      toast('Saved in this browser');
      break;
    }
    case 'open-saved': {
      const s = history().find((x) => x.id === id);
      if (s) {
        // Keep your current templates, and bring back the one-off decisions saved with this brief.
        const saved = s.state.custom ?? [];
        state = { ...FRESH, ...s.state, approval: s.state.approval ?? null, custom: [...carryOver(state.custom).filter((c) => !saved.some((x) => x.id === c.id)), ...saved] };
        inputText = state.request;
      }
      break;
    }
    case 'del-saved':
      setHistory(history().filter((x) => x.id !== id));
      break;
    case 'use-extra': {
      const x = state.replyExtras[Number(id)];
      if (x?.decisionId) {
        state.drafts[x.decisionId] = x.text;
        state.replyExtras = state.replyExtras.filter((_, k) => k !== Number(id));
      }
      break;
    }
    case 'extra-custom': {
      const x = state.replyExtras[Number(id)];
      if (x) {
        const cid = `custom-${Date.now()}`;
        const label = x.text.split(/\s+/).slice(0, 5).join(' ').slice(0, 60);
        state.custom = [...state.custom, { id: cid, label, question: `You mentioned “${x.text.slice(0, 150)}”. Can you confirm the details?`, mustKnow: false, mapId: baseMap().id, keep: false }];
        state.drafts[cid] = x.text;
        state.replyExtras = state.replyExtras.filter((_, k) => k !== Number(id));
        toast('Added as your own decision for this request');
      }
      break;
    }
    case 'drop-draft':
      delete state.drafts[id];
      break;
    case 'approve': {
      const by = (document.getElementById('appr-by') as HTMLInputElement | null)?.value.trim() ?? '';
      if (!by) return toast('Type who approved it');
      state.approval = { version: state.version, by: by.slice(0, 60), at: new Date().toISOString() };
      toast(`Recorded: v${state.version} approved by ${by}`);
      break;
    }
    case 'clear-approval':
      state.approval = null;
      break;
    case 'wipe': {
      if (el.dataset.armed !== '1') {
        el.dataset.armed = '1';
        el.textContent = 'Tap again to delete everything';
        window.setTimeout(() => {
          el.dataset.armed = '';
          el.textContent = 'Delete everything saved in this browser';
        }, 4000);
        return;
      }
      try {
        for (const k of Object.keys(localStorage)) if (k.startsWith('decision-map:')) localStorage.removeItem(k);
      } catch {
        /* ignore */
      }
      state = { ...FRESH };
      inputText = '';
      render();
      return toast('Everything saved in this browser is deleted');
    }
  }
  save();
  render();
});

document.addEventListener('input', (e) => {
  const t = e.target as HTMLElement;
  if (t.id === 'req') {
    inputText = (t as HTMLTextAreaElement).value;
    const c = document.getElementById('count');
    if (c) c.textContent = `${inputText.length.toLocaleString('en-IN')} / 8,000 characters`;
    const b = document.querySelector('[data-act="review"]') as HTMLButtonElement | null;
    if (b) b.disabled = !inputText.trim();
  } else if (t.dataset.draft) {
    state.drafts[t.dataset.draft] = (t as HTMLTextAreaElement).value;
    t.parentElement?.classList.toggle('filled', !!(t as HTMLTextAreaElement).value.trim());
    save();
  } else if (t.dataset.field) {
    state.briefEdits[t.dataset.field] = t.textContent ?? '';
    save();
  }
});

document.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'map') {
    state.mapId = t.value;
    state.answers = [];
    state.edits = {};
    state.version = 1;
    state.jump = undefined;
    state.approval = null;
    state.briefEdits = {};
  } else if (t.dataset.cedit && t.dataset.id) {
    const f = t.dataset.cedit as 'label' | 'question' | 'mustKnow' | 'keep';
    state.custom = state.custom.map((c) => {
      if (c.id !== t.dataset.id) return c;
      if (f === 'mustKnow' || f === 'keep') return { ...c, [f]: t.checked };
      const v = t.value.trim();
      return v ? { ...c, [f]: v.slice(0, f === 'label' ? 60 : 200) } : c;
    });
  } else if (t.id === 'with-risks') state.withRisks = t.checked;
  else if (t.id === 'cmp-a') state.cmpA = Number(t.value);
  else if (t.id === 'cmp-b') state.cmpB = Number(t.value);
  else return;
  save();
  render();
});

document.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (t.id === 'req' && (e.ctrlKey || e.metaKey) && e.key === 'Enter' && inputText.trim()) reviewNow(inputText);
  if (e.key === 'Enter' && t.dataset.jump && t.tagName === 'MARK') t.click();
});

initFx();
render();
