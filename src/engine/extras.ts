// Features on top of the core review: risk radar, smart reply matching,
// your own decisions, and version comparison. All plain, tested code.

import { Decision, DecisionMap } from './maps';
import { Confidence, Review, Status, judgeAnswer, sentences, splitReply } from './review';

/* ---------------- Risk radar ---------------- */

export interface Risk {
  id: string;
  title: string;
  quote: string; // the client's exact words
  start: number;
  why: string;
  say: string; // a line the freelancer can send to protect the project
}

const RISKS: Array<{ id: string; pattern: RegExp; title: string; why: string; say: string }> = [
  {
    id: 'like-big-app',
    pattern: /\b(like|similar to|same as)\s+(amazon|flipkart|myntra|zomato|swiggy|uber|ola|instagram|facebook|whatsapp|netflix|airbnb|apple|nike|paytm|zepto|blinkit)\b/i,
    title: 'Compared to a giant app',
    why: 'Big apps were built by hundreds of people. The client usually means two or three of its features, not all of them.',
    say: 'Which two or three things do you like most about it? I’ll plan around those.',
  },
  {
    id: 'unlimited',
    pattern: /\b(unlimited|endless)\s+(revisions?|changes|edits)\b|\bchanges? until (i am|i'm|we are|we're) (happy|satisfied)\b|\bas many (changes|revisions) as\b/i,
    title: 'No limit on changes',
    why: 'Open-ended changes are the most common way a fixed price turns into unpaid work.',
    say: 'My price includes two rounds of changes. Extra rounds are billed by the hour. Does that work for you?',
  },
  {
    id: 'rush',
    pattern: /\b(asap|urgent(ly)?|as soon as possible|by tomorrow|immediately|jaldi|right away)\b/i,
    title: 'Rush without a date',
    why: 'Urgency with no date means the client’s idea of “fast” and yours may be weeks apart.',
    say: 'What is the latest date this must be live, and is there an event tied to it?',
  },
  {
    id: 'open-list',
    pattern: /\b(etc\.?|and so on|and more|everything|all the features|whatever is needed|anything else)\b/i,
    title: 'Open-ended list',
    why: '“And more” turns a fixed list into an open one. Anything can be added later at the same price.',
    say: 'Could you list everything you need in the first version? Anything else can come in a second phase.',
  },
  {
    id: 'cheap',
    pattern: /\b(cheap|cheapest|low budget|tight budget|small budget|minimal cost|kam budget|sasta)\b/i,
    title: 'Budget pressure',
    why: 'A low budget with a full wish list means something has to be cut. Better to agree what now than argue later.',
    say: 'Here is what fits your budget, and what we can add later if you’d like.',
  },
  {
    id: 'ongoing',
    pattern: /\b(maintain|maintenance|support|manage it|keep it updated|updates?)\b(?![^.]*\b(months?|years?|weeks?|per|hours?)\b)/i,
    title: 'Ongoing work, no end date',
    why: 'Maintenance with no term or hours can quietly become a second job.',
    say: 'Should support be a monthly plan with set hours, or paid by the hour when needed?',
  },
  {
    id: 'third-party-content',
    pattern: /\b(my|our)\s+(nephew|niece|friend|cousin|brother|sister|son|daughter|team|designer|staff)\s+will\s+(send|give|share|provide|write|shoot|make)\b/i,
    title: 'Someone else supplies content',
    why: 'When a third person supplies photos or text, the launch waits on them, not on you.',
    say: 'When can I have the photos and text? I’ll set the launch date from the day I receive them.',
  },
  {
    id: 'free-trial',
    pattern: /\b(free|for exposure|portfolio piece|pay (you )?(later|after)|after (it|the site|the app) (makes|earns|works))\b/i,
    title: 'Payment is uncertain',
    why: 'Work promised for exposure or future earnings often goes unpaid.',
    say: 'I work with an advance: 40% to start, the rest on delivery.',
  },
];

export function risks(text: string): Risk[] {
  const out: Risk[] = [];
  for (const r of RISKS) {
    const m = new RegExp(r.pattern.source, r.pattern.flags.replace('g', '')).exec(text);
    if (!m) continue;
    out.push({ id: r.id, title: r.title, quote: m[0], start: m.index, why: r.why, say: r.say });
  }
  return out.sort((a, b) => a.start - b.start);
}

/* ---------------- Smart reply matching (improvement 1) ---------------- */

export interface ReplyMatch {
  decisionId: string;
  label: string;
  text: string;
  how: 'number' | 'words';
  confidence: Confidence; // high: settles it; check: read it once; low: will stay vague
  note: string; // why, in plain words
}

/** Something else in the reply: it changes a decision already answered, or speaks to one you did not ask about. */
export interface ReplyExtra {
  decisionId: string | null; // null = not on the map: maybe a new requirement
  label: string;
  text: string;
  kind: 'changes' | 'adds' | 'new';
}

function scoreSentence(d: Review['items'][number]['decision'], text: string): { score: number; hits: number } {
  const settle = d.settle.some((re) => new RegExp(re.source, re.flags.replace('g', '')).test(text));
  const hits = d.mention.reduce((a, re) => a + (text.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))?.length ?? 0), 0);
  return { score: settle ? 2 : hits > 0 ? 1 : 0, hits };
}

function labelMatch(r: Review, decisionId: string, text: string, how: 'number' | 'words', viaMention: boolean): Pick<ReplyMatch, 'confidence' | 'note'> {
  const d = r.items.find((i) => i.decision.id === decisionId)!.decision;
  const j = judgeAnswer(d, text);
  if (j.status === 'Unclear') return { confidence: 'low', note: `will stay vague: ${j.reason}` };
  if (how === 'words' && viaMention) return { confidence: 'check', note: 'found from a passing mention: check it answers the question' };
  return j.confidence === 'high' ? { confidence: 'high', note: 'settles it' } : { confidence: 'check', note: j.reason || 'read it once' };
}

/** Sentences left over after matching: do they change or add to other decisions, or is it something new? */
function extrasFrom(left: string[], r: Review, matched: Set<string>): ReplyExtra[] {
  const out: ReplyExtra[] = [];
  for (const text of left) {
    if (text.split(/\s+/).length < 3 || /^(thanks|thank you|hi|hello|regards|cheers)\b/i.test(text) && text.split(/\s+/).length < 5) continue;
    let best: { item: Review['items'][number]; score: number; hits: number } | null = null;
    for (const item of r.items) {
      if (matched.has(item.decision.id)) continue;
      const sc = scoreSentence(item.decision, text);
      if (sc.score && (!best || sc.score > best.score || (sc.score === best.score && sc.hits > best.hits))) best = { item, ...sc };
    }
    if (best) out.push({ decisionId: best.item.decision.id, label: best.item.decision.label, text, kind: best.item.status === 'Confirmed' ? 'changes' : 'adds' });
    else out.push({ decisionId: null, label: 'Not on the map', text, kind: 'new' });
  }
  return out;
}

/**
 * Match a client's whole reply to the open questions. Numbered parts ("1. ...") go to that question.
 * Without numbers, each open decision's own wording on the map is looked for in the reply, and the clause around it is proposed.
 * The user accepts or edits each match; nothing is applied on its own.
 */
export function matchReply(reply: string, r: Review): { matches: ReplyMatch[]; unmatched: string; extras: ReplyExtra[] } {
  const matches: ReplyMatch[] = [];
  const { answers, unmatched } = splitReply(reply, r.questions.length);
  for (const [n, text] of Object.entries(answers)) {
    const q = r.questions[Number(n) - 1];
    if (q) matches.push({ decisionId: q.item.decision.id, label: q.item.decision.label, text, how: 'number', ...labelMatch(r, q.item.decision.id, text, 'number', false) });
  }
  if (matches.length) {
    const left = sentences(unmatched).map((sp) => unmatched.slice(sp.start, sp.end).replace(/[.!?।]+$/, '').trim());
    return { matches, unmatched, extras: extrasFrom(left, r, new Set(matches.map((m) => m.decisionId))) };
  }
  if (matches.length === 0) {
    // No numbers: for each open question, pick the reply sentence that speaks to it most.
    // Settling wording beats a bare mention; more mentions beat fewer; ties go to the earlier sentence.
    const sents = sentences(reply).map((sp) => ({ ...sp, text: reply.slice(sp.start, sp.end).replace(/[.!?]+$/, '').trim() }));
    const used = new Set<number>();
    for (const q of r.questions) {
      const d = q.item.decision;
      let best: { i: number; score: number; hits: number } | null = null;
      sents.forEach((sn, i) => {
        const { score, hits } = scoreSentence(d, sn.text);
        if (!score) return;
        if (!best || score > best.score || (score === best.score && hits > best.hits)) best = { i, score, hits };
      });
      if (best) {
        const b = best as { i: number; score: number; hits: number };
        used.add(b.i);
        matches.push({ decisionId: d.id, label: d.label, text: sents[b.i].text, how: 'words', ...labelMatch(r, d.id, sents[b.i].text, 'words', b.score < 2) });
      }
    }
    const leftList = sents.filter((_, i) => !used.has(i)).map((x) => x.text);
    const left = leftList.join('. ');
    return {
      matches,
      unmatched: matches.length ? (left && left.split(/\s+/).length > 3 ? left : '') : reply.trim(),
      extras: matches.length ? extrasFrom(leftList, r, new Set(matches.map((m) => m.decisionId))) : [],
    };
  }
  return { matches, unmatched, extras: [] };
}

/* ---------------- Your own decisions (improvement 3) ---------------- */

export interface CustomDecision {
  id: string; // 'custom-<n>'
  label: string;
  question: string;
  mustKnow: boolean;
  /** the project type it belongs to; it never appears on another type's map */
  mapId?: string;
  /** false = only for the current request; true or missing = keep it for future requests of this type */
  keep?: boolean;
}

/** Your own decisions for this project type only, so a branding question never lands on a website brief. */
export function customFor(map: DecisionMap, custom: CustomDecision[]): CustomDecision[] {
  return custom.filter((c) => !c.mapId || c.mapId === map.id);
}

/** What carries over to a new request: decisions kept as templates. One-off decisions stay with their request. */
export function carryOver(custom: CustomDecision[]): CustomDecision[] {
  return custom.filter((c) => c.keep !== false);
}

export function withCustom(map: DecisionMap, all: CustomDecision[]): DecisionMap {
  const custom = customFor(map, all);
  if (!custom.length) return map;
  const extra: Decision[] = custom.map((c) => ({
    id: c.id,
    label: c.label.slice(0, 60),
    weight: c.mustKnow ? 2 : 1,
    question: c.question.slice(0, 200),
    briefField: c.label.slice(0, 60),
    settle: [],
    mention: [],
    openReason: 'your own decision: ask the client',
  }));
  return { ...map, decisions: [...map.decisions, ...extra] };
}

/* ---------------- Compare two versions (improvement 2) ---------------- */

export interface CompareRow {
  label: string;
  a: { status: Status; quote: string | null };
  b: { status: Status; quote: string | null };
  changed: boolean;
}

export function compare(a: Review, b: Review): CompareRow[] {
  return b.items.map((ib) => {
    const ia = a.items.find((x) => x.decision.id === ib.decision.id);
    const av = ia ? { status: ia.status, quote: ia.quote } : { status: 'Missing' as Status, quote: null };
    const bv = { status: ib.status, quote: ib.quote };
    return { label: ib.decision.label, a: av, b: bv, changed: av.status !== bv.status || av.quote !== bv.quote };
  });
}
