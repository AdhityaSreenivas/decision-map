import { describe, expect, it } from 'vitest';
import { getMap } from '../src/engine/maps';
import { review } from '../src/engine/review';
import { compare, matchReply, risks, withCustom } from '../src/engine/extras';
import { SAMPLES } from '../src/samples';

const BAKERY = SAMPLES[0].text;

describe('risk radar', () => {
  it('finds scope-creep phrases with the client’s exact words', () => {
    const t = 'Need an app like Zomato ASAP, with unlimited revisions, login, payments etc. My nephew will send the menu.';
    const found = risks(t);
    expect(found.map((r) => r.id)).toEqual(['like-big-app', 'rush', 'unlimited', 'open-list', 'third-party-content']);
    for (const r of found) expect(t.slice(r.start, r.start + r.quote.length)).toBe(r.quote);
  });
  it('stays quiet on a clear request', () => {
    expect(risks('Five page website, Rs 20,000, two rounds of changes, live by 10 February.')).toEqual([]);
  });
  it('support with a term is not flagged as open-ended', () => {
    expect(risks('Support for 3 months after launch.').map((r) => r.id)).not.toContain('ongoing');
    expect(risks('You will also maintain the site.').map((r) => r.id)).toContain('ongoing');
  });
});

describe('smart reply matching', () => {
  const map = getMap('website');
  const r = review(BAKERY, map);
  it('numbered replies go to their questions', () => {
    const { matches } = matchReply('1. Home, Menu, Order and Contact\n3) Rs 15,000 is the maximum', r);
    expect(matches.map((m) => m.how)).toEqual(['number', 'number']);
    expect(matches[0].decisionId).toBe(r.questions[0].item.decision.id);
  });
  it('an unnumbered reply is matched by the map’s own wording', () => {
    const { matches } = matchReply('We need 4 pages. The maximum budget is Rs 18,000. I will write the text myself.', r);
    const ids = matches.map((m) => m.decisionId);
    expect(ids).toContain('budget');
    expect(matches.every((m) => m.how === 'words')).toBe(true);
    expect(matches.find((m) => m.decisionId === 'budget')!.text).toContain('Rs 18,000');
  });
  it('a reply with nothing relevant is returned unmatched, not guessed', () => {
    const { matches, unmatched } = matchReply('Thanks, talk soon!', r);
    expect(matches).toEqual([]);
    expect(unmatched).toBe('Thanks, talk soon!');
  });
});

describe('your own decisions and compare', () => {
  it('a custom must-know decision is Missing and blocks quoting until answered', () => {
    const map = withCustom(getMap('website'), [{ id: 'custom-1', label: 'Hindi version', question: 'Do you need a Hindi version?', mustKnow: true }]);
    const all = review(BAKERY, map, [
      { decisionId: 'features', text: 'An order form is enough.', version: 2 },
      { decisionId: 'pages', text: 'Home, Menu, Order and Contact.', version: 2 },
      { decisionId: 'budget', text: 'Rs 15,000 maximum.', version: 2 },
    ]);
    expect(all.items.find((i) => i.decision.id === 'custom-1')!.status).toBe('Missing');
    expect(all.readyToQuote).toBe(false);
    const done = review(BAKERY, map, [{ decisionId: 'custom-1', text: 'No, English only.', version: 3 }]);
    expect(done.items.find((i) => i.decision.id === 'custom-1')!.status).toBe('Confirmed');
  });
  it('compare marks exactly the decisions that changed', () => {
    const map = getMap('website');
    const v1 = review(BAKERY, map);
    const v2 = review(BAKERY, map, [{ decisionId: 'pages', text: 'Home and Menu pages.', version: 2 }]);
    const rows = compare(v1, v2);
    expect(rows.filter((x) => x.changed).map((x) => x.label)).toEqual(['Pages']);
  });
});

describe('smart matching picks the right sentence', () => {
  it('pages, features, budget and domain each get their own sentence', () => {
    const r = review(BAKERY, getMap('website'));
    const { matches } = matchReply(
      'Thanks! We need Home, Menu, Order and Contact pages. A WhatsApp order form is enough, people pay at pickup. Our maximum budget is Rs 15,000. I already have a domain and hosting.',
      r,
    );
    const by = Object.fromEntries(matches.map((m) => [m.decisionId, m.text]));
    expect(by.pages).toBe('We need Home, Menu, Order and Contact pages');
    expect(by.features).toBe('A WhatsApp order form is enough, people pay at pickup');
    expect(by.budget).toBe('Our maximum budget is Rs 15,000');
    expect(by.domain).toBe('I already have a domain and hosting');
  });
});
