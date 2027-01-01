import './style.css';
import { MAPS, detectMap, getMap } from './engine/maps';
import { LEXICON_SIZE } from './engine/lexicon';
import { Answer, Review, UserEdit, brief, briefMarkdown, changes, questionsMessage, readinessLine, review, splitReply } from './engine/review';
import { SAMPLES } from './samples';

type Tab = 'review' | 'questions' | 'brief' | 'clarify' | 'history';

interface State {
  request: string;
  mapId: string | null;
  answers: Answer[];
  edits: Record<string, UserEdit>;
  briefEdits: Record<string, string>;
  version: number;
  tab: Tab;
  drafts: Record<string, string>; // unsaved answers typed under questions
  importNote?: string;
}

interface Saved {
  id: string;
  savedAt: string;
  title: string;
  state: Omit<State, 'tab' | 'drafts'>;
}

const KEY = 'decision-map:state:v1';
const HISTORY_KEY = 'decision-map:history:v1';
const MAX = 8000;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { drafts: {}, tab: 'review', briefEdits: {}, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { request: '', mapId: null, answers: [], edits: {}, briefEdits: {}, version: 1, tab: 'review', drafts: {} };
}

let state = load();
let inputText = state.request;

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
  localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
}

const currentMap = () => (state.mapId ? getMap(state.mapId) : detectMap(state.request));
const reviewAt = (v: number): Review =>
  review(
    state.request,
    currentMap(),
    state.answers.filter((a) => a.version <= v),
    v === state.version ? state.edits : {},
  );

function toast(msg: string) {
  const t = document.getElementById('toast')!;
  t.textContent = msg;
  t.hidden = false;
  window.clearTimeout((t as unknown as { timer: number }).timer);
  (t as unknown as { timer: number }).timer = window.setTimeout(() => (t.hidden = true), 2200);
}

function copy(text: string) {
  navigator.clipboard?.writeText(text).then(
    () => toast('Copied'),
    () => toast('Copy failed: select the text and copy it by hand'),
  );
}

function highlight(r: Review): string {
  const text = state.request;
  type Mark = { start: number; end: number; cls: string; title: string };
  const marks: Mark[] = [];
  for (const i of r.items) {
    if (!i.quote || i.sourceId !== 'request') continue;
    marks.push({ start: i.start, end: i.start + i.quote.length, cls: i.status === 'Confirmed' ? 'qc' : 'qu', title: `${i.status}: ${i.decision.label}` });
  }
  marks.sort((a, b) => a.start - b.start || b.end - a.end);
  const flat: Mark[] = [];
  for (const m of marks) if (!flat.length || m.start >= flat[flat.length - 1].end) flat.push(m);
  const vague = r.vagueInRequest;
  const wrapVague = (from: number, to: number) => {
    let out = '';
    let j = from;
    for (const v of vague) {
      if (v.start < from || v.end > to) continue;
      out += esc(text.slice(j, v.start)) + `<span class="vw" title="Vague: ${esc(v.why)}">${esc(text.slice(v.start, v.end))}</span>`;
      j = v.end;
    }
    return out + esc(text.slice(j, to));
  };
  let html = '';
  let i = 0;
  for (const m of flat) {
    html += wrapVague(i, m.start);
    html += `<mark class="${m.cls}" title="${esc(m.title)}">${wrapVague(m.start, m.end)}</mark>`;
    i = m.end;
  }
  html += wrapVague(i, text.length);
  return html;
}

function statusClass(s: string) {
  return { Confirmed: 'c', Unclear: 'u', Missing: 'm', 'Not needed': 'n' }[s] ?? 'm';
}

function viewReview(r: Review): string {
  const count = (s: string) => r.items.filter((i) => i.status === s).length;
  return `
  <div class="ready ${r.readyToQuote ? 'ok' : ''}">
    <div><div class="muted small">Brief v${state.version} · ${esc(r.map.label)}</div>
    <div class="score">Readiness ${r.readiness}%</div>
    <div class="meter" aria-hidden="true"><span style="width:${r.readiness}%"></span></div>
    <div class="small">${r.readyToQuote ? 'Ready to quote: every blocking decision is settled.' : `${r.blockingOpen.length} blocking decision${r.blockingOpen.length === 1 ? '' : 's'} open: ${esc(r.blockingOpen.map((i) => i.decision.label).join(', '))}`}</div></div>
    <button class="btn" data-act="copy-line">Copy readiness line</button>
  </div>
  <p class="small muted">${count('Confirmed')} confirmed, ${count('Unclear')} unclear, ${count('Missing')} missing${count('Not needed') ? `, ${count('Not needed')} not needed` : ''}. Blocking decisions count double. Ready to quote only when none is open, whatever the percentage.</p>
  <div class="tiles" role="list">
    ${r.items
      .map(
        (i) => `<div class="tile ${statusClass(i.status)}" role="listitem">
        <div class="tname">${esc(i.decision.label)}${i.decision.weight === 2 ? ' <span class="blk" title="Blocking">●</span>' : ''}</div>
        <div class="tstat">${esc(i.status.toUpperCase())}</div></div>`,
      )
      .join('')}
  </div>
  <h2>Items</h2>
  ${r.items
    .map((i) => {
      const src = r.sources.find((s) => s.id === i.sourceId);
      return `<div class="item">
      <div class="ihead"><span class="tag ${statusClass(i.status)}">${esc(i.status)}</span> <strong>${esc(i.decision.label)}</strong>
      ${i.byUser ? '<span class="small muted">edited by you</span>' : ''}</div>
      ${i.quote && i.status !== 'Not needed' ? `<q>${esc(i.quote)}</q> <span class="small muted">from ${esc(src?.label ?? 'the request')}</span>` : ''}
      ${i.reason ? `<div class="small why">${esc(i.reason)}</div>` : ''}
      <div class="iact">
        ${i.status !== 'Not needed' && i.status !== 'Confirmed' ? `<button class="link" data-act="not-needed" data-id="${i.decision.id}">Not needed</button>` : ''}
        ${i.status === 'Confirmed' && !i.byUser ? `<button class="link" data-act="unclear" data-id="${i.decision.id}">Mark unclear</button>` : ''}
        ${i.byUser ? `<button class="link" data-act="undo" data-id="${i.decision.id}">Undo</button>` : ''}
      </div></div>`;
    })
    .join('')}`;
}

function viewQuestions(r: Review): string {
  if (!r.questions.length) return '<h2>Questions</h2><p>Nothing is open. Every decision on the map is settled.</p>';
  return `<div class="between"><h2>Questions to send</h2><button class="btn primary" data-act="copy-q">Copy as one message</button></div>
  <p class="small muted">Blocking questions first: they change the price or the date. ${r.questions.length} of ${r.items.filter((i) => i.status === 'Unclear' || i.status === 'Missing').length} open decisions are asked; the rest can wait.</p>
  <ol class="qlist">${r.questions
    .map((q) => `<li><span class="lvl ${q.level.toLowerCase()}">${q.level}</span> ${esc(q.item.decision.question)}</li>`)
    .join('')}</ol>
  <pre class="plain">${esc(questionsMessage(r))}</pre>`;
}

function viewBrief(r: Review): string {
  const rows = brief(r);
  const del = r.items.filter((i) => i.status === 'Confirmed');
  return `<div class="between"><h2>Brief v${state.version}</h2><button class="btn primary" data-act="copy-brief">Copy brief as Markdown</button></div>
  <p class="small muted">Built from Confirmed items only. Everything else reads "To be confirmed". Click a value to edit it.</p>
  <table class="tbl"><thead><tr><th>Field</th><th>Value</th><th>Source</th></tr></thead><tbody>
  ${rows
    .map((b) => {
      const edited = state.briefEdits[b.field];
      return `<tr class="${b.confirmed ? '' : 'tbc'}"><td>${esc(b.field)}</td>
      <td><span class="editable" contenteditable="true" data-field="${esc(b.field)}" role="textbox" aria-label="${esc(b.field)}">${esc(edited ?? b.value)}</span>${edited !== undefined ? ' <span class="small muted">edited by you</span>' : ''}</td>
      <td class="small">${esc(b.source)}</td></tr>`;
    })
    .join('')}
  </tbody></table>
  <h2>Deliverables checklist (confirmed only)</h2>
  <ul class="check">${del.length ? del.map((i) => `<li><label><input type="checkbox"> ${esc(i.decision.label)}: "${esc(i.quote ?? '')}"</label></li>`).join('') : '<li class="muted">Nothing confirmed yet.</li>'}</ul>`;
}

function viewClarify(r: Review): string {
  const versions = [];
  for (let v = 1; v <= state.version; v++) {
    const rv = reviewAt(v);
    const prev = v > 1 ? reviewAt(v - 1) : null;
    const ch = prev ? changes(prev, rv) : [];
    versions.push(`<div class="ver ${v === state.version ? 'cur' : ''}">
      <div class="vh"><strong>v${v}</strong> <span class="small muted">${v === 1 ? 'from the request' : `client answered ${state.answers.filter((a) => a.version === v).length}`}</span></div>
      <div class="score small">Readiness ${rv.readiness}%</div>
      <div class="meter" aria-hidden="true"><span style="width:${rv.readiness}%"></span></div>
      <div class="small">${rv.items.filter((i) => i.status === 'Confirmed' || i.status === 'Not needed').length} of ${rv.items.length} decisions settled</div>
      <div class="small ${rv.readyToQuote ? 'okt' : 'bad'}">${rv.readyToQuote ? 'no blocking decision open' : `${rv.blockingOpen.length} blocking still open`}</div>
      ${ch.length ? `<ul class="chg">${ch.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    </div>`);
  }
  const open = r.questions;
  return `<h2>Clarify with the client</h2>
  <p class="small muted">Paste or type each client answer under its question, then create the next brief version. The answer becomes the quoted source for that decision. A vague answer stays Unclear.</p>
  ${
    open.length
      ? `<details class="import"${state.importNote ? ' open' : ''}><summary>Paste the client's whole reply instead</summary>
      <p class="small muted">If the client answered by number ("1. Home and Menu", "2. a form is enough"), each numbered part is placed under its question below. Check each one before you create the next version.</p>
      <textarea id="reply-import" rows="4" placeholder="The client's reply, as they sent it"></textarea>
      <button class="btn" data-act="import-reply">Place answers under questions</button>
      ${state.importNote ? `<p class="small">${esc(state.importNote)}</p>` : ''}</details>` +
        open
          .map(
            (q) => `<div class="ans"><label for="a-${q.item.decision.id}"><span class="lvl ${q.level.toLowerCase()}">${q.level}</span> ${q.n}. ${esc(q.item.decision.question)}</label>
      <textarea id="a-${q.item.decision.id}" data-draft="${q.item.decision.id}" rows="2" placeholder="Client's answer, in their words">${esc(state.drafts[q.item.decision.id] ?? '')}</textarea></div>`,
          )
          .join('') + `<button class="btn primary" data-act="next-version">Create brief v${state.version + 1} from these answers</button>`
      : '<p>Every decision is settled.</p>'
  }
  <h2>Brief versions</h2>
  <div class="versions">${versions.join('')}</div>
  ${state.version > 1 ? '<button class="link" data-act="undo-version">Undo the last version</button>' : ''}`;
}

function viewHistory(): string {
  const h = history();
  return `<div class="between"><h2>Saved briefs</h2><button class="btn primary" data-act="save-brief" ${state.request ? '' : 'disabled'}>Save this brief</button></div>
  <p class="small muted">Saved only in this browser. Nothing is sent to a server.</p>
  ${
    h.length
      ? `<ul class="hist">${h
          .map(
            (s) => `<li><div><strong>${esc(s.title)}</strong><div class="small muted">${esc(new Date(s.savedAt).toLocaleString())} · v${s.state.version}</div></div>
        <div><button class="btn" data-act="open-saved" data-id="${s.id}">Open</button> <button class="link" data-act="del-saved" data-id="${s.id}">Delete</button></div></li>`,
          )
          .join('')}</ul>`
      : '<p class="muted">No saved briefs yet.</p>'
  }`;
}

function render() {
  const app = document.getElementById('app')!;
  const r = state.request.trim() ? reviewAt(state.version) : null;
  const map = currentMap();
  const tabs: Array<[Tab, string]> = [
    ['review', 'Review'],
    ['questions', `Questions${r ? ` (${r.questions.length})` : ''}`],
    ['brief', `Brief v${state.version}`],
    ['clarify', 'Clarify'],
    ['history', 'Saved'],
  ];
  app.innerHTML = `
  <header class="top"><div class="brand"><span class="logo" aria-hidden="true"></span><div><h1>Decision Map</h1>
  <p>Know what a client request settles, what it leaves open, and when the brief is ready to quote.</p></div></div>
  <nav class="tabs" aria-label="Views">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${state.tab === k ? 'on' : ''}" ${state.tab === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav></header>
  <main class="wrap">
    <section class="pane paste">
      <label for="req"><h2>Paste one request</h2></label>
      <textarea id="req" maxlength="${MAX}" placeholder="Paste the client's message from chat or email…">${esc(inputText)}</textarea>
      <div class="row"><button class="btn primary" data-act="review" ${inputText.trim() ? '' : 'disabled'}>Check against the map</button>
      <span class="small muted" id="count">${inputText.length}/${MAX}</span><button class="link" data-act="clear">Clear</button></div>
      <div class="small muted">Samples:</div>
      <div class="chips">${SAMPLES.map((s, i) => `<button class="chip" data-sample="${i}">${esc(s.title)}</button>`).join('')}</div>
      <p class="small note">Runs entirely in this browser: no account, no server, nothing stored outside this browser.</p>
      ${
        r
          ? `<div class="row"><label for="map" class="small">Project type</label><select id="map">${MAPS.map((m) => `<option value="${m.id}" ${m.id === map.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select>
      <span class="small muted">${state.mapId ? 'chosen by you' : 'detected, change if wrong'}</span></div>
      <h2>Original request</h2><div class="orig">${highlight(r)}</div>
      <div class="small legend"><mark class="qc">quoted in a Confirmed item</mark> <mark class="qu">quoted in an Unclear item</mark> <span class="vw">vague word</span></div>`
          : ''
      }
    </section>
    <section class="pane out" aria-live="polite">
      ${
        r
          ? { review: viewReview, questions: viewQuestions, brief: viewBrief, clarify: viewClarify, history: () => viewHistory() }[state.tab](r)
          : state.tab === 'history'
            ? viewHistory()
            : `<div class="intro"><h2>How it works</h2><ol>
        <li>Paste a request. Decision Map detects the project type and you confirm it.</li>
        <li>Each decision on that type's map is Confirmed (with the client's exact words), Unclear, or Missing.</li>
        <li>A lexicon of ${LEXICON_SIZE} vague words ("modern", "ASAP", "around") keeps guesses out of Confirmed.</li>
        <li>Copy five to seven questions, blocking ones first.</li>
        <li>Record each client answer under its question. Each round makes a new brief version with a readiness score and a list of what changed.</li></ol>
        <p class="muted small">Nothing is sent anywhere. Every rule is plain code you can read in the repository.</p></div>`
      }
    </section>
  </main>
  <footer>Decision Map · built for MeetAndHack 2026 (BuildX), final round · rules-only, no AI calls, works offline once loaded</footer>
  <div id="toast" class="toast" role="status" hidden></div>`;
}

function reviewNow(text: string) {
  state = { ...state, request: text.slice(0, MAX), mapId: null, answers: [], edits: {}, briefEdits: {}, version: 1, drafts: {}, tab: 'review' };
  save();
  render();
}

document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest('[data-act],[data-tab],[data-sample]') as HTMLElement | null;
  if (!el) return;
  if (el.dataset.tab) {
    state.tab = el.dataset.tab as Tab;
    save();
    return render();
  }
  if (el.dataset.sample) {
    inputText = SAMPLES[Number(el.dataset.sample)].text;
    return reviewNow(inputText);
  }
  const r = state.request.trim() ? reviewAt(state.version) : null;
  const id = el.dataset.id ?? '';
  switch (el.dataset.act) {
    case 'review':
      return reviewNow(inputText);
    case 'clear':
      inputText = '';
      state = { request: '', mapId: null, answers: [], edits: {}, briefEdits: {}, version: 1, tab: 'review', drafts: {} };
      localStorage.removeItem(KEY);
      toast('Cleared from this browser');
      return render();
    case 'not-needed':
      state.edits[id] = { status: 'Not needed' };
      break;
    case 'unclear':
      state.edits[id] = { status: 'Unclear' };
      break;
    case 'undo':
      delete state.edits[id];
      break;
    case 'copy-line':
      if (r) copy(readinessLine(r));
      return;
    case 'copy-q':
      if (r) copy(questionsMessage(r));
      return;
    case 'copy-brief':
      if (r) {
        let md = briefMarkdown(r, state.version);
        for (const [f, v] of Object.entries(state.briefEdits)) md = md.replace(new RegExp(`\\| ${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\| [^|]*\\|`), `| ${f} | ${v} (edited by you) |`);
        copy(md);
      }
      return;
    case 'next-version': {
      const entries = Object.entries(state.drafts).filter(([, t]) => t.trim());
      if (!entries.length) return toast('Type at least one answer first');
      const v = state.version + 1;
      state.answers = [...state.answers, ...entries.map(([decisionId, text]) => ({ decisionId, text: text.trim(), version: v }))];
      for (const [decisionId] of entries) delete state.edits[decisionId];
      state.version = v;
      state.drafts = {};
      state.importNote = undefined;
      toast(`Brief v${v} created`);
      break;
    }
    case 'import-reply': {
      const text = (document.getElementById('reply-import') as HTMLTextAreaElement | null)?.value ?? '';
      if (!text.trim() || !r) return toast('Paste the reply first');
      const { answers, unmatched } = splitReply(text, r.questions.length);
      const placed = Object.entries(answers);
      for (const [n, t] of placed) {
        const q = r.questions[Number(n) - 1];
        if (q) state.drafts[q.item.decision.id] = t;
      }
      state.importNote = placed.length
        ? `Placed ${placed.length} answer${placed.length > 1 ? 's' : ''} under questions ${placed.map(([n]) => n).join(', ')}.${unmatched ? ` Not placed (no question number): "${unmatched.slice(0, 160)}"` : ''}`
        : 'No numbered answers found. Type each answer under its question instead.';
      break;
    }
    case 'undo-version':
      state.answers = state.answers.filter((a) => a.version < state.version);
      state.version = Math.max(1, state.version - 1);
      break;
    case 'save-brief': {
      const h = history();
      const title = state.request.slice(0, 60) + (state.request.length > 60 ? '…' : '');
      const { tab: _t, drafts: _d, importNote: _n, ...rest } = state;
      void _t;
      void _d;
      void _n;
      h.unshift({ id: String(Date.now()), savedAt: new Date().toISOString(), title, state: rest });
      setHistory(h.slice(0, 30));
      toast('Saved in this browser');
      break;
    }
    case 'open-saved': {
      const s = history().find((x) => x.id === id);
      if (s) {
        state = { ...s.state, tab: 'review', drafts: {} };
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
    document.getElementById('count')!.textContent = `${inputText.length}/${MAX}`;
    (document.querySelector('[data-act="review"]') as HTMLButtonElement).disabled = !inputText.trim();
  } else if (t.dataset.draft) {
    state.drafts[t.dataset.draft] = (t as HTMLTextAreaElement).value;
    save();
  } else if (t.dataset.field) {
    state.briefEdits[t.dataset.field] = t.textContent ?? '';
    save();
  }
});

document.addEventListener('change', (e) => {
  const t = e.target as HTMLSelectElement;
  if (t.id === 'map') {
    state.mapId = t.value;
    state.answers = [];
    state.edits = {};
    state.version = 1;
    save();
    render();
  }
});

document.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).id === 'req' && (e.ctrlKey || e.metaKey) && e.key === 'Enter') reviewNow(inputText);
});

render();
