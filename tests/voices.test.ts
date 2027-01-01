import { describe, it, expect } from 'vitest';
import { viewLanding } from '../src/landing';

describe('what people told us', () => {
  const html = viewLanding('', false, 8000);
  it('shows all six comments with name and college', () => {
    for (const [n, c] of [['Dhanya', 'SKCET'], ['Surjune', 'SKCAS'], ['Akshay', 'Jain'], ['Shivashylee', 'SKI'], ['Ghosh', 'Jain'], ['Roger', 'SRM']]) {
      expect(html).toContain(`<b>${n}</b><span>${c}</span>`);
    }
    expect((html.match(/<figure class="voice/g) || []).length).toBe(6);
  });
  it('comes after the paste box, so the main action stays near the top', () => {
    expect(html.indexOf('id="voices-h"')).toBeGreaterThan(html.indexOf('id="req"'));
  });
  it('is left out while editing a request', () => {
    expect(viewLanding('x', true, 8000)).not.toContain('voices-h');
  });
});
