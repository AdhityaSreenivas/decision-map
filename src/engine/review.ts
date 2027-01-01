// Decision Map review: the request (and later each client answer) is checked
// against the map for the project type. Every Confirmed or Unclear item carries
// a quote, and the quote lock checks in code that the quote is an exact part of
// its source. Missing is any decision on the map that nothing settles.

import { Decision, DecisionMap } from './maps';
import { LexiconHit, lexiconHits } from './lexicon';
export type { LexiconHit };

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
  /** high: settled in the words the map looks for. check: answered, but read it once. low: not settled. */
  confidence: Confidence;
}

export type Confidence = 'high' | 'check' | 'low';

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

/** Split text into sentences with offsets: a sentence ends at . ! ? । or a line break. */
export function sentences(text: string): Span[] {
  const out: Span[] = [];
  const re = /[^.!?।\n]+(?:[.!?।]+|\n|$)/g;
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

/** Words that say the client has not decided yet. An answer with one of these is never Confirmed. */
export const UNSURE =
  /\b(don'?t know|do not know|dont know|not sure|unsure|maybe|may be|perhaps|probably|will (check|confirm|let you know|tell you|decide|get back)|let me (check|think|ask|confirm)|get back to you|tbd|tbc|to be decided|not decided|undecided|haven'?t decided|no idea|depends|either|or so|pata nahi|dekhte hain|baad mein|sochte hain)\b|(?<![\p{L}\p{M}])(शायद|पता नहीं|बाद में)(?![\p{L}\p{M}])/iu;

/** A "no" or "not" just before the words, as in "not by 20 January". "No later than" is not a negation. */
function negated(text: string, at: number): boolean {
  const before = text.slice(Math.max(0, at - 28), at);
  const clause = before.split(/[,;.!?।]/).pop() ?? '';
  if (/\b(no|not) (later|more) than\s*$/i.test(clause) || /\bnot (exceed|over|above|more)\b/i.test(clause)) return false;
  return /\b(not|no|never|don'?t|doesn'?t|isn'?t|won'?t|without|nahi|nahin|mat)\b[^,;]{0,14}$/i.test(clause) || /(नहीं|मत)\s*$/u.test(clause);
}

/** Every settling match that is not negated, in order. */
function settleMatches(text: string, res: RegExp[]): Span[] {
  const out: Span[] = [];
  for (const r of res) {
    const re = new RegExp(r.source, r.flags.includes('g') ? r.flags : r.flags + 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      if (!negated(text, m.index)) out.push({ start: m.index, end: m.index + m[0].length });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

const VALUE_KIND: Record<string, string> = { deadline: 'dates', budget: 'amounts' };
const norm = (s: string) => s.toLowerCase().replace(/[\s,.]+/g, '').replace(/(st|nd|rd|th)$/, '');

/** Two different dates or amounts for one decision: the client has to pick one. */
export function conflictIn(d: Decision, text: string): string | null {
  const kind = VALUE_KIND[d.id];
  if (!kind) return null;
  const vals = [...new Map(settleMatches(text, d.settle).map((m) => [norm(text.slice(m.start, m.end)), text.slice(m.start, m.end)])).values()];
  return vals.length > 1 ? `two different ${kind}: ${vals.slice(0, 3).map((v) => `"${v.trim().replace(/[.,;:]+$/, '')}"`).join(' and ')}. Which one?` : null;
}

export function fromSource(d: Decision, src: Source): Omit<Item, 'byUser'> | null {
  const settle = settleMatches(src.text, d.settle)[0] ?? null;
  const negatedOnly = !settle && !!firstMatch(src.text, d.settle);
  const hit = settle ?? firstMatch(src.text, d.settle) ?? firstMatch(src.text, d.mention);
  if (!hit) return null;
  const c = clauseAround(src.text, hit.start, hit.end);
  const quote = src.text.slice(c.start, c.end);
  if (!quoteLock(src.text, quote, c.start)) return null; // never happens for code-cut quotes; kept as the rule
  const vague = lexiconHits(quote, c.start);
  const conflict = conflictIn(d, src.text);
  const unsure = UNSURE.test(quote);
  const confirmed = !!settle && vague.length === 0 && !conflict && !unsure;
  let reason = '';
  if (!confirmed) {
    if (conflict) reason = conflict;
    else if (negatedOnly) reason = `the client says what it is not: ${d.openReason}`;
    else if (unsure) reason = 'the client is not sure yet';
    else if (vague.length) reason = `vague: ${vague.map((v) => `"${v.word}" (${v.why})`).join(', ')}`;
    else reason = d.openReason;
  }
  return { decision: d, status: confirmed ? 'Confirmed' : 'Unclear', quote, sourceId: src.id, start: c.start, vague, reason, confidence: confirmed ? 'high' : 'low' };
}

const YES_NO = /^\s*(yes|yeah|yep|yup|ok|okay|sure|fine|no|nope|haan|ha|nahi|ji)\b[\s.!]*$/i;

/**
 * How an answer typed under a question settles it. Used for the brief and to label matches before they count.
 * An answer is never Confirmed when the client is unsure, uses a vague word, gives two different values,
 * says only "yes" to an either-or question, or gives no date or amount where one is needed.
 */
export function judgeAnswer(d: Decision, text: string, offset = 0): { status: 'Confirmed' | 'Unclear'; confidence: Confidence; reason: string; vague: LexiconHit[] } {
  const vague = lexiconHits(text, offset);
  const conflict = conflictIn(d, text);
  const settles = settleMatches(text, d.settle).length > 0;
  if (UNSURE.test(text)) return { status: 'Unclear', confidence: 'low', reason: 'the client is not sure yet', vague };
  if (conflict) return { status: 'Unclear', confidence: 'low', reason: conflict, vague };
  if (vague.length) return { status: 'Unclear', confidence: 'low', reason: `vague: ${vague.map((v) => `"${v.word}" (${v.why})`).join(', ')}`, vague };
  if (YES_NO.test(text) && /\bor\b/i.test(d.question)) return { status: 'Unclear', confidence: 'low', reason: 'a yes or no to a question with two options does not say which', vague };
  if (VALUE_KIND[d.id] && !settles) return { status: 'Unclear', confidence: 'low', reason: `partly answered: ${d.openReason}`, vague };
  return { status: 'Confirmed', confidence: settles || !d.settle.length ? 'high' : 'check', reason: settles || !d.settle.length ? '' : 'answered in their own words: read it once', vague };
}

/** An answer typed under a question speaks to that decision. Its own words become the quote. */
function fromAnswer(d: Decision, src: Source): Omit<Item, 'byUser'> {
  const text = src.text;
  const sent = sentences(text);
  const span = sent.length ? { start: sent[0].start, end: sent[Math.min(sent.length, 2) - 1].end } : { start: 0, end: text.length };
  const quote = text.slice(span.start, span.end);
  // Judge the whole answer, so "Rs 15,000. Or maybe Rs 25,000." is caught even past the quoted part.
  const j = judgeAnswer(d, text);
  return { decision: d, status: j.status, quote, sourceId: src.id, start: span.start, vague: lexiconHits(quote, span.start), reason: j.reason, confidence: j.confidence };
}

export function review(request: string, map: DecisionMap, answers: Answer[] = [], edits: Record<string, UserEdit> = {}): Review {
  const sources: Source[] = [{ id: 'request', label: 'the request', text: request }];
  const items: Item[] = map.decisions.map((d) => {
    let item: Omit<Item, 'byUser'> =
      fromSource(d, sources[0]) ?? { decision: d, status: 'Missing', quote: null, sourceId: null, start: -1, vague: [], reason: d.openReason, confidence: 'low' };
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

export interface ScoreRow {
  label: string;
  mustKnow: boolean;
  weight: number;
  status: Status;
  earned: number;
  why: string;
}

/** Every decision's share of the score. Must-know decisions count double. */
export function readinessBreakdown(r: Review): ScoreRow[] {
  return r.items.map((i) => {
    const settled = i.status === 'Confirmed' || i.status === 'Not needed';
    return {
      label: i.decision.label,
      mustKnow: i.decision.weight === 2,
      weight: i.decision.weight,
      status: i.status,
      earned: settled ? i.decision.weight : 0,
      why: i.status === 'Confirmed' ? 'answered' : i.status === 'Not needed' ? 'marked not needed by you' : i.reason,
    };
  });
}

/** Why the brief is or is not ready to quote, in one or two plain sentences. */
export function readyWhy(r: Review): string {
  const must = r.items.filter((i) => i.decision.weight === 2);
  if (r.readyToQuote) {
    const skipped = must.filter((i) => i.status === 'Not needed').map((i) => i.decision.label.toLowerCase());
    return `All ${must.length} must-know decisions are settled${skipped.length ? ` (you marked ${skipped.join(', ')} as not needed)` : ''}. The ${r.readiness}% is how complete the whole brief is; the smaller open details do not change the price or the date.`;
  }
  return `Not ready while a must-know decision is open: ${r.blockingOpen.map((i) => `${i.decision.label.toLowerCase()} (${i.reason})`).join('; ')}. The ${r.readiness}% only says how complete the brief is. It never makes a brief ready to quote on its own.`;
}

export function readinessLine(r: Review): string {
  const open = r.blockingOpen.map((i) => i.decision.label.toLowerCase());
  if (r.readyToQuote) return `Readiness ${r.readiness}%. Every blocking decision is settled: ready to quote.`;
  return `Readiness ${r.readiness}%. ${open.length} blocking decision${open.length === 1 ? '' : 's'} open: ${open.join(', ')}.`;
}

export interface BriefRow {
  id: string;
  field: string;
  value: string;
  source: string;
  confirmed: boolean;
  check?: boolean; // answered in the client's own words: worth reading once
}

/** The brief template reads Confirmed items only. Everything else reads "To be confirmed". */
export function brief(r: Review): BriefRow[] {
  return r.items.map((i) => {
    if (i.status === 'Confirmed' && i.quote) {
      const src = r.sources.find((s) => s.id === i.sourceId);
      return { id: i.decision.id, field: i.decision.briefField, value: `"${i.quote}"`, source: src ? src.label : 'the request', confirmed: true, check: i.confidence === 'check' };
    }
    if (i.status === 'Not needed') return { id: i.decision.id, field: i.decision.briefField, value: 'Not needed', source: 'marked by you', confirmed: true };
    const q = r.questions.find((x) => x.item === i);
    return {
      id: i.decision.id,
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
  after.items.forEach((a) => {
    const b = before.items.find((x) => x.decision.id === a.decision.id);
    if (!b) {
      out.push(`+ ${a.decision.label}: new decision added`);
      return;
    }
    if (a.status !== b.status) {
      const what = a.status === 'Confirmed' && a.quote ? `${plain(a.status)}: "${a.quote}"` : plain(a.status);
      out.push(`+ ${a.decision.label}: ${plain(b.status)} → ${what}`);
    } else if (a.status === 'Confirmed' && b.status === 'Confirmed' && a.quote !== b.quote) {
      out.push(`! ${a.decision.label} changed: "${b.quote}" → "${a.quote}"`);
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
