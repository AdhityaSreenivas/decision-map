import './style.css';
import { MAPS, detectMap, getMap } from './engine/maps';
import { LEXICON_SIZE } from './engine/lexicon';
import { Answer, Item, Review, UserEdit, brief, briefMarkdown, changes, questionsMessage, readinessLine, review } from './engine/review';
import { CustomDecision, ReplyMatch, compare, matchReply, risks, withCustom } from './engine/extras';
import { SAMPLES } from './samples';
import { afterRender, initFx, radarSvg } from './fx';

type Tab = 'check' | 'ask' | 'reply' | 'brief';
type View = 'work' | 'saved' | 'how';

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
  state: Pick<State, 'request' | 'mapId' | 'answers' | 'edits' | 'briefEdits' | 'version' | 'custom'>;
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
  withRisks: true,
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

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
  return `<svg class="ring ${ready ? 'ok' : pct >= 50 ? 'mid' : 'low'}" viewBox="0 0 110 110" role="img" aria-label="Readiness ${pct} percent">
    <defs>
      <linearGradient id="gOk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0fb59a"/><stop offset="1" stop-color="#8be04a"/></linearGradient>
      <linearGradient id="gMid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb347"/><stop offset="1" stop-color="#ff7a6b"/></linearGradient>
      <linearGradient id="gLow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a6b"/><stop offset="1" stop-color="#e0405a"/></linearGradient>
    </defs>
    <circle cx="55" cy="55" r="${r}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="12"/>
    <circle class="arc" data-pct="${pct}" data-c="${c}" cx="55" cy="55" r="${r}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round"
      stroke-dasharray="${(c * pct) / 100} ${c}" transform="rotate(-90 55 55)"/>
    <text x="55" y="53" text-anchor="middle" class="ring-n">${pct}%</text>
    <text x="55" y="71" text-anchor="middle" class="ring-l">ready</text>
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
        ${!r.readyToQuote || r.questions.length ? `<button class="btn primary" data-tab="ask">Ask the client ${r.questions.length} question${r.questions.length === 1 ? '' : 's'} →</button>` : ''}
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
          ? `<p class="why">${i.vague.length ? `Vague: ${esc(i.vague.map((v) => `“${v.word}” (${v.why})`).join(', '))}.` : `Mentioned, but ${esc(i.reason)}${/[?.!]$/.test(i.reason) ? '' : '.'}`}</p>`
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
      <h3 class="gh">Must know before quoting</h3>
      ${must.map((i) => itemCard(i, r)).join('')}
      <h3 class="gh">Good to know</h3>
      ${nice.map((i) => itemCard(i, r)).join('')}
      <details class="card addown" ${state.custom.length ? '' : ''}>
        <summary>+ Add your own decision to this map</summary>
        <p class="small muted">Something you always ask, like “Do you need a Hindi version?” It joins the map, the questions and the brief.</p>
        <label class="small">Decision <input id="c-label" maxlength="60" placeholder="e.g. Hindi version"></label>
        <label class="small">Question to ask <input id="c-q" maxlength="200" placeholder="e.g. Do you also need the site in Hindi?"></label>
        <label class="small chk"><input type="checkbox" id="c-must"> Must know before quoting</label>
        <button class="btn small" data-act="add-custom">Add decision</button>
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
          ${how ? `<span class="matched">${how === 'number' ? 'matched by number' : 'matched from their words'}</span>` : ''}</label>
          <textarea id="a-${esc(id)}" data-draft="${esc(id)}" rows="2" placeholder="Their answer, in their words">${esc(state.drafts[id] ?? '')}</textarea></div>`;
        })
        .join('')}
      <div class="row"><button class="btn primary big" data-act="next-version">Create brief v${state.version + 1}</button>
      <span class="small muted">${Object.values(state.drafts).filter((t) => t.trim()).length} of ${open.length} answered</span></div>
    </section>`
        : `<section class="card pad"><h3>Nothing open</h3><p>Every decision is answered.</p></section>`
    }
  </div>`;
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
          <td class="small">${esc(row.source)}</td></tr>`;
        })
        .join('')}
      </tbody></table>
    </section>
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
    <p class="small muted">Private by design: everything runs in your browser. No account, no server, no AI.</p>
    <button class="btn primary big" data-sample="0">Try it with an example</button>
  </section></main>`;
}

function viewLanding(): string {
  const phrases = ['like Swiggy', 'unlimited changes', 'ASAP', 'my nephew will send the photos', 'something modern', 'budget around 15k', 'and more features later', 'free trial first', 'simple design', 'ongoing support'];
  return `<main class="landing ${editing ? 'editing' : ''}">
    ${
      editing
        ? ''
        : `<section class="hero-wrap">
      <div class="blobs" aria-hidden="true"><span class="b1"></span><span class="b2"></span><span class="b3"></span></div>
      <div class="hero-in">
        <div class="hero">
          <span class="kicker reveal">For freelancers who get briefs on WhatsApp</span>
          <h1 class="split">${'Don’t quote on a'.split(' ').map((w, i) => `<span class="sw" style="--i:${i}">${w}</span>`).join(' ')} <span class="sw hl" style="--i:4">half-brief.</span></h1>
          <p class="lead reveal">Paste a client’s request. Decision Map checks it against everything a project like it needs, shows what’s answered and what isn’t, warns you about risky phrases, and tells you the moment it’s safe to quote.</p>
          <div class="hero-cta reveal">
            <button class="btn glow big" data-sample="0">Try the bakery example <span class="arrow">→</span></button>
            <button class="btn ghost big" data-act="focus-paste">Paste my own request</button>
          </div>
          <div class="hero-trust reveal"><span>✓ No sign-in</span><span>✓ Works on your phone</span><span>✓ Nothing leaves your browser</span></div>
        </div>
        ${radarSvg()}
      </div>
      <div class="marquee" aria-hidden="true"><div class="mq-track">${[...phrases, ...phrases].map((p) => `<span class="mq-chip">⚑ ${esc(p)}</span>`).join('')}</div></div>
    </section>`
    }
    <section class="card paste spot reveal" id="paste">
      <label for="req" class="paste-label">${editing ? 'Edit the request' : 'Paste the client’s request'}</label>
      <textarea id="req" maxlength="${MAX}" placeholder="For example: “Need a website for my salon, something modern, ASAP. People should be able to book.”">${esc(inputText)}</textarea>
      <div class="row between"><div class="row"><button class="btn primary big" data-act="review" ${inputText.trim() ? '' : 'disabled'}>Check the brief <span class="arrow">→</span></button>
      ${editing ? '<button class="btn" data-act="cancel-edit">Cancel</button>' : ''}</div>
      <span class="small muted" id="count">${inputText.length.toLocaleString('en-IN')} / 8,000 characters</span></div>
      ${editing ? '' : `<p class="small muted try">No request handy? Try one:</p><div class="chips">${SAMPLES.map((s, i) => `<button class="chip" style="--i:${i}" data-sample="${i}">${esc(s.title)}</button>`).join('')}</div>`}
      <p class="privacy small">🔒 Private by design: the check runs in your browser. Nothing is uploaded or stored anywhere else.</p>
    </section>
    ${
      editing
        ? ''
        : `<section class="three">
      <div class="card feat spot tilt reveal"><span class="big-n">1</span><h3>Check</h3><p>See which decisions the client answered, which are vague, and which they never mentioned, with their own words as proof.</p>
        <div class="fv fv1"><i class="c"></i><i class="u"></i><i class="m"></i><i class="c"></i><i class="u"></i><i class="c"></i><i class="m"></i><i class="c"></i><i class="u"></i></div></div>
      <div class="card feat spot tilt reveal"><span class="big-n">2</span><h3>Ask</h3><p>Get the questions that matter most, plus a warning for every risky phrase, ready to send on WhatsApp or email.</p>
        <div class="fv fv2"><span class="bub a">Which pages do you need?</span><span class="bub b">Home, Menu, Order 👍</span></div></div>
      <div class="card feat spot tilt reveal"><span class="big-n">3</span><h3>Ready</h3><p>Paste their reply. Each round raises the readiness score, until Decision Map says it’s safe to quote.</p>
        <div class="fv fv3"><span class="mini-ring"></span><b>35% → 76%</b></div></div>
    </section>
    <section class="numbers reveal">
      <div><strong>+41</strong><span>readiness points from one client reply in the bakery example</span></div>
      <div><strong>8</strong><span>kinds of risky phrase caught, each with a polite line to send</span></div>
      <div><strong>5</strong><span>project types mapped, plus any decision you add yourself</span></div>
    </section>`
    }
  </main>`;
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
  else if (!r || editing) body = viewLanding();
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
    <button class="brand" data-view="work" aria-label="Decision Map home"><span class="logo" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <span><strong>Decision Map</strong><em>Know when a brief is ready to quote</em></span></button>
    <nav class="topnav">
      <button data-view="saved" class="${state.view === 'saved' ? 'on' : ''}">Saved briefs</button>
      <button data-view="how" class="${state.view === 'how' ? 'on' : ''}">How it works</button>
      ${r && state.view === 'work' ? '<button data-act="clear" title="Clears this brief from this browser">New request</button>' : ''}
    </nav>
  </header>
  ${body}
  <footer><span>Private by design: runs in your browser, no account, no server, no AI.</span><span>Built by team TechGeeks for MeetAndHack 2026 (BuildX).</span></footer>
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

function reviewNow(text: string) {
  state = { ...FRESH, request: text.slice(0, MAX), custom: state.custom };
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
    case 'cancel-edit':
      editing = false;
      return render();
    case 'clear':
      inputText = '';
      state = { ...FRESH, custom: state.custom };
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
      if (!label || !question) return toast('Give the decision a name and a question');
      state.custom = [...state.custom, { id: `custom-${Date.now()}`, label, question, mustKnow }];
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
      if (r) {
        let md = briefMarkdown(r, state.version);
        for (const [f, v] of Object.entries(state.briefEdits)) md = md.replace(new RegExp(`\\| ${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\| [^|]*\\|`), `| ${f} | ${v} (edited by you) |`);
        copy(md, 'Brief copied as Markdown');
      }
      return;
    case 'download':
      if (r) {
        const blob = new Blob([briefMarkdown(r, state.version)], { type: 'text/markdown' });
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
      const { matches, unmatched } = matchReply(text, r);
      state.matchedHow = {};
      matches.forEach((m: ReplyMatch) => {
        state.drafts[m.decisionId] = m.text;
        state.matchedHow[m.decisionId] = m.how;
      });
      state.replyNote = matches.length
        ? `Matched ${matches.length} answer${matches.length > 1 ? 's' : ''}. Check them below.${unmatched ? ` Not matched: “${unmatched.slice(0, 120)}”` : ''}`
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
      for (const [decisionId] of entries) delete state.edits[decisionId];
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
      const { request, mapId, answers, edits, briefEdits, version, custom } = state;
      h.unshift({ id: String(Date.now()), savedAt: new Date().toISOString(), title, state: { request, mapId, answers, edits, briefEdits, version, custom } });
      setHistory(h.slice(0, 30));
      toast('Saved in this browser');
      break;
    }
    case 'open-saved': {
      const s = history().find((x) => x.id === id);
      if (s) {
        state = { ...FRESH, ...s.state, custom: s.state.custom ?? [] };
        inputText = state.request;
      }
      break;
    }
    case 'del-saved':
      setHistory(history().filter((x) => x.id !== id));
      break;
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
