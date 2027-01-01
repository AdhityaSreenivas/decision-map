// Decision Map review: the request (and later each client answer) is checked
// against the map for the project type. Every Confirmed or Unclear item carries
// a quote, and the quote lock checks in code that the quote is an exact part of
// its source. Missing is any decision on the map that nothing settles.

import { Decision, DecisionMap } from './maps';
import { LexiconHit, lexiconHits } from './lexicon';

export type Status = 'Confirmed' | 'Unclear' | 'Missing' | 'Not needed';

export interface Source {
  id: string; // 'request' or 'answer:<decisionId>:<n>'
  label: string; // "the request", "client answer to question 2"
  text: string;
}

export interface Item {
  decision: Decision;
  status: Status;
  quote: string | null;
  sourceId: string | null;
  start: number; // offset in the source text, -1 if no quote
  vague: LexiconHit[];
  reason: string; // why it is Unclear or Missing
  byUser: boolean; // the user changed it by hand
}

export interface Answer {
  decisionId: string;
  text: string;
  version: number; // the brief version this answer created
}

export interface UserEdit {
  status: 'Not needed' | 'Unclear';
}

export interface Review {
  map: DecisionMap;
  sources: Source[];
  items: Item[];
  readiness: number; // 0..100, weighted
  settledWeight: number;
  totalWeight: number;
  blockingOpen: Item[];
  readyToQuote: boolean;
  questions: Array<{ n: number; item: Item; level: 'Blocking' | 'Important' | 'Useful' }>;
  vagueInRequest: LexiconHit[];
}

export interface Span {
  start: number;
  end: number;
}

/** Split text into sentences with offsets: a sentence ends at . ! ? or a line break. */
export function sentences(text: string): Span[] {
  const out: Span[] = [];
  const re = /[^.!?\n]+(?:[.!?]+|\n|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let start = m.index;
    let end = m.index + m[0].length;
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /[\s]/.test(text[end - 1])) end--;
    if (end > start) out.push({ start, end });
    if (m[0].length === 0) re.lastIndex++;
  }
  return out;
}

/** The clause around a match: cut at commas, semicolons and sentence ends. */
export function clauseAround(text: string, start: number, end: number): Span {
  const sent = sentences(text).find((s) => start >= s.start && start < s.end) ?? { start: 0, end: text.length };
  // A comma between digits (15,000) is part of a number, not a clause break.
  const isBreak = (i: number) => /[,;:()]/.test(text[i]) && !(text[i] === ',' && /\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? ''));
  let a = start;
  let b = end;
  while (a > sent.start && !isBreak(a - 1)) a--;
  while (b < sent.end && !isBreak(b)) b++;
  // Long clauses joined by "and" are split, so one quote backs one point.
  const words = (x: number, y: number) => text.slice(x, y).trim().split(/\s+/).length;
  if (words(a, b) > 8) {
    const before = text.slice(a, start).toLowerCase().lastIndexOf(' and ');
    if (before >= 0) a = a + before + 5;
    const after = /\s+and\s/i.exec(text.slice(end - 1, b));
    if (after) b = end - 1 + after.index;
  }
  while (a < b && /[\s"'“”]/.test(text[a])) a++;
  if (/^(and|but|also)\s/i.test(text.slice(a, b))) a += text.slice(a).search(/\s/) + 1;
  while (b > a && /[\s.!?"'“”]/.test(text[b - 1])) b--;
  return { start: a, end: b };
}

/** Quote lock: a quote is trusted only if it is an exact part of its source at the stated place. */
export function quoteLock(sourceText: string, quote: string, start: number): boolean {
  return start >= 0 && quote.length > 0 && sourceText.slice(start, start + quote.length) === quote;
}

function firstMatch(text: string, res: RegExp[]): Span | null {
  let best: Span | null = null;
  for (const r of res) {
    const m = new RegExp(r.source, r.flags.replace('g', '')).exec(text);
    if (m && (!best || m.index < best.start)) best = { start: m.index, end: m.index + m[0].length };
  }
  return best;
}

export function fromSource(d: Decision, src: Source): Omit<Item, 'byUser'> | null {
  const settle = firstMatch(src.text, d.settle);
  const hit = settle ?? firstMatch(src.text, d.mention);
  if (!hit) return null;
  const c = clauseAround(src.text, hit.start, hit.end);
  const quote = src.text.slice(c.start, c.end);
  if (!quoteLock(src.text, quote, c.start)) return null; // never happens for code-cut quotes; kept as the rule
  const vague = lexiconHits(quote, c.start);
  const confirmed = !!settle && vague.length === 0;
  return {
    decision: d,
    status: confirmed ? 'Confirmed' : 'Unclear',
    quote,
    sourceId: src.id,
    start: c.start,
    vague,
    reason: confirmed ? '' : vague.length ? `vague: ${vague.map((v) => `"${v.word}" (${v.why})`).join(', ')}` : d.openReason,
  };
}

/** An answer typed under a question speaks to that decision. Its own words become the quote. */
function fromAnswer(d: Decision, src: Source): Omit<Item, 'byUser'> {
  const text = src.text;
  const sent = sentences(text);
  const span = sent.length ? { start: sent[0].start, end: sent[Math.min(sent.length, 2) - 1].end } : { start: 0, end: text.length };
  const quote = text.slice(span.start, span.end);
  const vague = lexiconHits(quote, span.start);
  return {
    decision: d,
    status: vague.length ? 'Unclear' : 'Confirmed',
    quote,
    sourceId: src.id,
    start: span.start,
    vague,
    reason: vague.length ? `vague: ${vague.map((v) => `"${v.word}" (${v.why})`).join(', ')}` : '',
  };
}

export function review(request: string, map: DecisionMap, answers: Answer[] = [], edits: Record<string, UserEdit> = {}): Review {
  const sources: Source[] = [{ id: 'request', label: 'the request', text: request }];
  const items: Item[] = map.decisions.map((d) => {
    let item: Omit<Item, 'byUser'> =
      fromSource(d, sources[0]) ?? { decision: d, status: 'Missing', quote: null, sourceId: null, start: -1, vague: [], reason: d.openReason };
    // Later answers to this decision replace earlier ones.
    answers
      .filter((a) => a.decisionId === d.id && a.text.trim())
      .forEach((a, i) => {
        const src: Source = { id: `answer:${d.id}:${i + 1}`, label: `client answer (v${a.version})`, text: a.text.trim() };
        sources.push(src);
        item = fromAnswer(d, src);
      });
    const e = edits[d.id];
    if (e) return { ...item, status: e.status, reason: e.status === 'Not needed' ? 'marked not needed by you' : 'marked unclear by you', byUser: true };
    return { ...item, byUser: false };
  });

  const totalWeight = items.reduce((a, i) => a + i.decision.weight, 0);
  const settledWeight = items.filter((i) => i.status === 'Confirmed' || i.status === 'Not needed').reduce((a, i) => a + i.decision.weight, 0);
  const open = items.filter((i) => i.status === 'Unclear' || i.status === 'Missing');
  const blockingOpen = open.filter((i) => i.decision.weight === 2);
  const ranked = [...open].sort((a, b) => b.decision.weight - a.decision.weight || map.decisions.indexOf(a.decision) - map.decisions.indexOf(b.decision));
  let important = 0;
  const questions = ranked.slice(0, 7).map((item, i) => {
    let level: 'Blocking' | 'Important' | 'Useful' = 'Useful';
    if (item.decision.weight === 2) level = 'Blocking';
    else if (important++ < 3) level = 'Important';
    return { n: i + 1, item, level };
  });

  return {
    map,
    sources,
    items,
    readiness: totalWeight ? Math.round((settledWeight / totalWeight) * 100) : 0,
    settledWeight,
    totalWeight,
    blockingOpen,
    readyToQuote: blockingOpen.length === 0,
    questions,
    vagueInRequest: lexiconHits(request),
  };
}

export function readinessLine(r: Review): string {
  const open = r.blockingOpen.map((i) => i.decision.label.toLowerCase());
  if (r.readyToQuote) return `Readiness ${r.readiness}%. Every blocking decision is settled: ready to quote.`;
  return `Readiness ${r.readiness}%. ${open.length} blocking decision${open.length === 1 ? '' : 's'} open: ${open.join(', ')}.`;
}

export interface BriefRow {
  field: string;
  value: string;
  source: string;
  confirmed: boolean;
}

/** The brief template reads Confirmed items only. Everything else reads "To be confirmed". */
export function brief(r: Review): BriefRow[] {
  return r.items.map((i) => {
    if (i.status === 'Confirmed' && i.quote) {
      const src = r.sources.find((s) => s.id === i.sourceId);
      return { field: i.decision.briefField, value: `"${i.quote}"`, source: src ? src.label : 'the request', confirmed: true };
    }
    if (i.status === 'Not needed') return { field: i.decision.briefField, value: 'Not needed', source: 'marked by you', confirmed: true };
    const q = r.questions.find((x) => x.item === i);
    return {
      field: i.decision.briefField,
      value: i.quote ? `To be confirmed (the client wrote "${i.quote}")` : 'To be confirmed',
      source: q ? `question ${q.n}` : 'open',
      confirmed: false,
    };
  });
}

export function briefMarkdown(r: Review, version: number): string {
  const lines = [`# Project brief v${version}: ${r.map.label}`, '', readinessLine(r), '', '| Field | Value | Source |', '|---|---|---|'];
  for (const b of brief(r)) lines.push(`| ${b.field} | ${b.value.replace(/\|/g, '/')} | ${b.source} |`);
  lines.push('', '## Deliverables (confirmed only)', '');
  const del = r.items.filter((i) => i.status === 'Confirmed');
  if (!del.length) lines.push('- Nothing confirmed yet');
  for (const i of del) lines.push(`- [ ] ${i.decision.label}: "${i.quote}"`);
  return lines.join('\n');
}

export function questionsMessage(r: Review): string {
  if (!r.questions.length) return 'Thanks, I have everything I need to send you a quote.';
  const lines = ['Thanks for the details. A few questions before I can give you a price and a date:', ''];
  for (const q of r.questions) lines.push(`${q.n}. ${q.item.decision.question}`);
  return lines.join('\n');
}

/** What changed between two reviews, in plain words, for the version history. */
const PLAIN: Record<string, string> = { Confirmed: 'Answered', Unclear: 'Vague', Missing: 'Not answered', 'N/A': 'Not needed' };
const plain = (s: string) => PLAIN[s] ?? s;

export function changes(before: Review, after: Review): string[] {
  const out: string[] = [];
  after.items.forEach((a, idx) => {
    const b = before.items[idx];
    if (a.status !== b.status) {
      const what = a.status === 'Confirmed' && a.quote ? `${plain(a.status)}: "${a.quote}"` : plain(a.status);
      out.push(`+ ${a.decision.label}: ${plain(b.status)} → ${what}`);
    } else if (a.sourceId !== b.sourceId && a.quote) {
      // The client answered, but the answer did not settle it. Say so rather than hide it.
      out.push(`= ${a.decision.label}: still ${plain(a.status).toLowerCase()}, answer "${a.quote}"${a.reason ? ` (${a.reason})` : ''}`);
    }
  });
  return out;
}

/**
 * Reply import: split a client's whole reply into answers by question number.
 * Lines that start with "1.", "1)", "1:", "1 -" or "Q1" begin an answer; the lines after belong to it.
 * Nothing is matched by guessing: text with no number is reported as unmatched for the user to place.
 */
export function splitReply(reply: string, questionCount: number): { answers: Record<number, string>; unmatched: string } {
  const answers: Record<number, string> = {};
  const unmatched: string[] = [];
  let current: number | null = null;
  for (const raw of reply.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(?:q(?:uestion)?\s*)?(\d{1,2})\s*(?:[.):]|\s-)\s*(.*)$/i);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= questionCount) {
      current = Number(m[1]);
      answers[current] = (answers[current] ? answers[current] + ' ' : '') + m[2].trim();
    } else if (current !== null) {
      answers[current] = `${answers[current]} ${line}`.trim();
    } else {
      unmatched.push(line);
    }
  }
  for (const k of Object.keys(answers)) if (!answers[Number(k)]) delete answers[Number(k)];
  return { answers, unmatched: unmatched.join(' ') };
}
