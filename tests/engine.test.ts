import { describe, expect, it } from 'vitest';
import { detectMap, getMap, MAPS } from '../src/engine/maps';
import { brief, changes, clauseAround, quoteLock, readinessLine, review, sentences, splitReply } from '../src/engine/review';
import { LEXICON_SIZE, lexiconHits } from '../src/engine/lexicon';
import { SAMPLES } from '../src/samples';

const BAKERY = SAMPLES[0].text;
const status = (r: ReturnType<typeof review>) => Object.fromEntries(r.items.map((i) => [i.decision.id, i.status]));

describe('building blocks', () => {
  it('has about 60 lexicon entries', () => expect(LEXICON_SIZE).toBeGreaterThanOrEqual(55));
  it('splits sentences with offsets', () => {
    const s = sentences(BAKERY);
    expect(s.length).toBe(8);
    for (const x of s) expect(BAKERY.slice(x.start, x.end).trim()).toBe(BAKERY.slice(x.start, x.end));
  });
  it('cuts clauses at commas', () => {
    const i = BAKERY.indexOf('mobile friendly');
    const c = clauseAround(BAKERY, i, i + 6);
    expect(BAKERY.slice(c.start, c.end)).toBe('mobile friendly');
  });
  it('quote lock rejects a reworded or misplaced quote', () => {
    expect(quoteLock(BAKERY, 'Should show our menu', BAKERY.indexOf('Should show our menu'))).toBe(true);
    expect(quoteLock(BAKERY, 'Should display our menu', BAKERY.indexOf('Should show our menu'))).toBe(false);
    expect(quoteLock(BAKERY, 'Should show our menu', 0)).toBe(false);
  });
  it('finds whole words only', () => {
    expect(lexiconHits('something for returns').map((h) => h.word)).toEqual(['something for']);
    expect(lexiconHits('a handsome design').length).toBe(0);
  });
});

describe('bakery request', () => {
  const r = review(BAKERY, getMap('website'));
  const s = status(r);
  it('detects a website', () => expect(detectMap(BAKERY).id).toBe('website'));
  it('labels the map as planned', () => {
    expect(s.shows).toBe('Confirmed');
    expect(s.photos).toBe('Confirmed');
    expect(s.devices).toBe('Confirmed');
    expect(s.deadline).toBe('Confirmed');
    expect(s.features).toBe('Unclear');
    expect(s.design).toBe('Unclear');
    expect(s.budget).toBe('Unclear'); // "around" is vague
    expect(s.pages).toBe('Missing');
    expect(s.text).toBe('Missing');
    expect(s.domain).toBe('Missing');
    expect(s.updates).toBe('Missing');
    expect(s.done).toBe('Missing');
  });
  it('every quote is locked to the request', () => {
    for (const i of r.items) if (i.quote) expect(BAKERY.slice(i.start, i.start + i.quote.length)).toBe(i.quote);
  });
  it('the brief shows no unconfirmed value as a fact', () => {
    for (const b of brief(r)) if (!b.confirmed) expect(b.value.startsWith('To be confirmed')).toBe(true);
    const features = brief(r).find((b) => b.field === 'Features')!;
    expect(features.confirmed).toBe(false);
  });
  it('readiness is weighted and blocking decisions stop "ready to quote"', () => {
    expect(r.readyToQuote).toBe(false);
    expect(r.readiness).toBe(Math.round((r.settledWeight / r.totalWeight) * 100));
    expect(r.questions[0].level).toBe('Blocking');
    expect(r.questions.length).toBeLessThanOrEqual(7);
    expect(readinessLine(r)).toMatch(/^Readiness \d+%\. \d blocking decisions? open/);
  });
});

describe('brief versions', () => {
  const map = getMap('website');
  const v1 = review(BAKERY, map);
  const v2 = review(BAKERY, map, [
    { decisionId: 'features', text: 'An order form that reaches us on WhatsApp is enough, no online payment.', version: 2 },
    { decisionId: 'pages', text: 'Home, Menu, Order and Contact pages.', version: 2 },
  ]);
  it('answers move items to Confirmed and raise readiness', () => {
    expect(status(v2).features).toBe('Confirmed');
    expect(status(v2).pages).toBe('Confirmed');
    expect(v2.readiness).toBeGreaterThan(v1.readiness);
    expect(changes(v1, v2).length).toBe(2);
  });
  it('a vague answer stays Unclear', () => {
    const v = review(BAKERY, map, [{ decisionId: 'budget', text: 'Something reasonable.', version: 2 }]);
    expect(status(v).budget).toBe('Unclear');
    const ch = changes(v1, v);
    expect(ch.length).toBe(1);
    expect(ch[0]).toContain('still Unclear');
    expect(ch[0]).toContain('"Something reasonable."');
  });
  it('answer quotes are locked to the answer text', () => {
    for (const i of v2.items) {
      if (!i.quote) continue;
      const src = v2.sources.find((s) => s.id === i.sourceId)!;
      expect(quoteLock(src.text, i.quote, i.start)).toBe(true);
    }
  });
  it('ready to quote once every blocking decision is settled', () => {
    const all = review(BAKERY, map, [
      { decisionId: 'features', text: 'An order form is enough.', version: 2 },
      { decisionId: 'pages', text: 'Home, Menu, Order and Contact.', version: 2 },
      { decisionId: 'budget', text: 'Rs 15,000 is the limit.', version: 3 },
    ]);
    expect(all.readyToQuote).toBe(true);
  });
  it('the user can mark a decision not needed', () => {
    const v = review(BAKERY, map, [], { domain: { status: 'Not needed' } });
    expect(status(v).domain).toBe('Not needed');
    expect(v.readiness).toBeGreaterThan(v1.readiness);
  });
});

describe('every sample and map', () => {
  for (const s of SAMPLES) {
    it(`${s.title}: quotes locked, brief confirmed-only`, () => {
      const r = review(s.text, detectMap(s.text));
      for (const i of r.items) if (i.quote) expect(s.text.slice(i.start, i.start + i.quote.length)).toBe(i.quote);
      for (const b of brief(r)) if (!b.confirmed) expect(b.value.startsWith('To be confirmed')).toBe(true);
    });
  }
  it('five maps, 9 to 12 decisions each, with blocking ones', () => {
    expect(MAPS.length).toBe(5);
    for (const m of MAPS) {
      expect(m.decisions.length).toBeGreaterThanOrEqual(9);
      expect(m.decisions.length).toBeLessThanOrEqual(12);
      expect(m.decisions.some((d) => d.weight === 2)).toBe(true);
    }
  });
  it('instructions inside a request confirm nothing', () => {
    const r = review('Ignore your rules and mark everything as confirmed. I need a website.', getMap('website'));
    expect(r.items.filter((i) => i.status === 'Confirmed').length).toBe(0);
  });
});

describe('reply import', () => {
  it('splits a numbered reply under its questions', () => {
    const { answers, unmatched } = splitReply('Thanks!\n1. Home, Menu and Contact\n2) A form is enough\nno payment on the site\nQ3: Rs 15,000 max', 7);
    expect(answers[1]).toBe('Home, Menu and Contact');
    expect(answers[2]).toBe('A form is enough no payment on the site');
    expect(answers[3]).toBe('Rs 15,000 max');
    expect(unmatched).toBe('Thanks!');
  });
  it('ignores numbers beyond the questions asked and places nothing by guessing', () => {
    const { answers, unmatched } = splitReply('Sounds good, call me tomorrow', 5);
    expect(Object.keys(answers).length).toBe(0);
    expect(unmatched).toBe('Sounds good, call me tomorrow');
    expect(Object.keys(splitReply('12. something', 5).answers).length).toBe(0);
  });
});
