// The landing page: a loud poster-style front door, a scroll story, a small hands-on demo, then the paste box.
import { SAMPLES } from './samples';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/* ---------- the hands-on demo ---------- */

interface DemoRow {
  id: string;
  label: string;
  status: 'm' | 'u' | 'c';
  why: string;
  reply: string;
  must: boolean;
}

const DEMO_MESSAGE = 'Need a modern website quickly. Should show our menu and let people order cakes online.';
const DEMO: DemoRow[] = [
  { id: 'menu', label: 'Menu on the site', status: 'c', why: '“Should show our menu”', reply: '', must: true },
  { id: 'pages', label: 'Pages', status: 'm', why: 'Not mentioned', reply: 'Home, Menu, Order and Contact.', must: true },
  { id: 'budget', label: 'Budget', status: 'm', why: 'Not mentioned', reply: 'Our maximum is Rs 15,000.', must: true },
  { id: 'date', label: 'Launch date', status: 'u', why: '“quickly” has no date', reply: 'Before 1 March, when the branch opens.', must: true },
  { id: 'pay', label: 'How orders are paid', status: 'u', why: '“order online” could mean anything', reply: 'WhatsApp order form, pay at pickup.', must: true },
  { id: 'look', label: 'Look and feel', status: 'u', why: '“modern” is a feeling, not a design', reply: 'Like our menu card: cream and brown.', must: false },
  { id: 'domain', label: 'Domain and hosting', status: 'm', why: 'Not mentioned', reply: 'I already have both.', must: false },
];

export const demo = { answered: new Set<string>(), last: '' };

export function demoAsk(id: string) {
  demo.answered.add(id);
  demo.last = id;
}
export function demoReset() {
  demo.answered.clear();
  demo.last = '';
}
export function demoReady(): boolean {
  return DEMO.every((d) => !d.must || d.status === 'c' || demo.answered.has(d.id));
}

function demoSection(): string {
  const done = (d: DemoRow) => d.status === 'c' || demo.answered.has(d.id);
  const n = DEMO.filter(done).length;
  const pct = Math.round((n / DEMO.length) * 100);
  const ready = demoReady();
  const mustLeft = DEMO.filter((d) => d.must && !done(d)).length;
  const bubbles = DEMO.filter((d) => demo.answered.has(d.id))
    .map((d) => `<li class="dm-bub you ${demo.last === d.id ? 'fresh' : ''}"><b>You asked about ${esc(d.label.toLowerCase())}</b></li><li class="dm-bub them ${demo.last === d.id ? 'fresh' : ''}"><b>Client</b>${esc(d.reply)}</li>`)
    .join('');
  return `<section class="blk blk-pink chev" id="try" aria-labelledby="try-h">
    <div class="blk-in">
      <h2 id="try-h" class="mega"><span class="rise">Play the client.</span> <span class="rise">Watch it fill up.</span></h2>
      <p class="blk-lead">A bakery owner sent this. Press <b>Ask</b> on a decision to get the client’s answer, and see the brief get closer to a safe quote.</p>
      <div class="dm">
        <div class="dm-chat">
          <p class="dm-lbl">The chat</p>
          <ul class="dm-thread">
            <li class="dm-bub them first"><b>Client</b>${esc(DEMO_MESSAGE)}</li>
            ${bubbles}
          </ul>
          <div class="dm-meter" role="img" aria-label="Readiness ${pct} percent">
            <div class="dm-num"><span>${pct}</span><small>% ready</small></div>
            <div class="dm-bar"><i style="width:${pct}%"></i></div>
            <p class="dm-state ${ready ? 'ok' : ''}">${ready ? 'Every must-know is answered. Safe to quote.' : `${mustLeft} must-know decision${mustLeft === 1 ? '' : 's'} still open. Don’t quote yet.`}</p>
          </div>
        </div>
        <div class="dm-code">
          <p class="dm-file">brief.v${1 + demo.answered.size}</p>
          <ol class="dm-rows">
            ${DEMO.map((d) => {
              const ok = done(d);
              const cls = ok ? 'c' : d.status;
              const tag = ok ? 'Answered' : d.status === 'u' ? 'Vague' : 'Missing';
              return `<li class="dm-row ${cls} ${demo.last === d.id ? 'fresh' : ''}">
                <span class="dm-tag ${cls}">${tag}</span>
                <span class="dm-txt"><b>${esc(d.label)}</b>${d.must ? '<em>must know</em>' : ''}<small>${ok ? esc(d.reply || d.why) : esc(d.why)}</small></span>
                ${ok ? '<span class="dm-ok" aria-hidden="true">✓</span>' : `<button class="dm-ask" data-act="demo-ask" data-id="${d.id}">Ask</button>`}
              </li>`;
            }).join('')}
          </ol>
          <div class="dm-foot">
            ${ready ? '<span class="stamp">Safe to quote</span>' : ''}
            ${demo.answered.size ? '<button class="sq-link" data-act="demo-reset">Start again</button>' : ''}
          </div>
        </div>
      </div>
    </div>
  </section>`;
}

/* ---------- the hero picture: a folded map with a pin ---------- */

function heroArt(): string {
  return `<div class="hero-art" aria-hidden="true">
    <svg class="map3d" viewBox="0 0 520 520">
      <defs>
        <linearGradient id="pA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff8e6"/><stop offset="1" stop-color="#f1e2b8"/></linearGradient>
        <linearGradient id="pB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe3f8"/><stop offset="1" stop-color="#9fc2e8"/></linearGradient>
        <linearGradient id="pC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbd0df"/><stop offset="1" stop-color="#eea3bf"/></linearGradient>
        <radialGradient id="pin" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffb09a"/><stop offset=".55" stop-color="#f47a5c"/><stop offset="1" stop-color="#b4412a"/></radialGradient>
        <radialGradient id="shadow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#0c2119" stop-opacity=".35"/><stop offset="1" stop-color="#0c2119" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="270" cy="440" rx="210" ry="34" fill="url(#shadow)"/>
      <g class="fold">
        <polygon points="70,170 200,120 200,380 70,430" fill="url(#pA)" stroke="#0c2119" stroke-width="4" stroke-linejoin="round"/>
        <polygon points="200,120 330,170 330,430 200,380" fill="url(#pB)" stroke="#0c2119" stroke-width="4" stroke-linejoin="round"/>
        <polygon points="330,170 460,120 460,380 330,430" fill="url(#pC)" stroke="#0c2119" stroke-width="4" stroke-linejoin="round"/>
        <g stroke="#0c2119" stroke-width="3" fill="none" stroke-linecap="round" opacity=".28">
          <path d="M90 230 L185 196"/><path d="M90 300 L185 266"/><path d="M220 190 L310 224"/><path d="M220 300 L310 334"/><path d="M350 240 L440 206"/><path d="M350 330 L440 296"/>
        </g>
        <path class="route" d="M105 360 C 150 300, 190 330, 230 280 S 300 210, 350 250 S 410 220, 420 180" fill="none" stroke="#0c2119" stroke-width="5" stroke-dasharray="4 14" stroke-linecap="round"/>
        <g class="marks">
          <rect x="95" y="348" width="22" height="22" fill="#d4e96b" stroke="#0c2119" stroke-width="3"/>
          <rect x="221" y="268" width="22" height="22" fill="#f5b313" stroke="#0c2119" stroke-width="3"/>
          <rect x="340" y="238" width="22" height="22" fill="#f47a5c" stroke="#0c2119" stroke-width="3"/>
        </g>
      </g>
      <g class="pin">
        <path d="M420 178 C 380 130, 360 96, 360 70 A 60 60 0 0 1 480 70 C 480 96, 460 130, 420 178 Z" fill="url(#pin)" stroke="#0c2119" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="420" cy="70" r="22" fill="#fff8e6" stroke="#0c2119" stroke-width="4"/>
        <path d="M410 70 l7 8 l14 -16" fill="none" stroke="#0c2119" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <ellipse cx="398" cy="46" rx="10" ry="6" fill="#fff" opacity=".55" transform="rotate(-30 398 46)"/>
      </g>
    </svg>
  </div>`;
}

const letters = (word: string, start: number) =>
  word
    .split('')
    .map((ch, i) => `<span class="lt" style="--i:${start + i}">${ch}</span>`)
    .join('');

/* ---------- what people said: six comments, their own words (spelling fixes only) ---------- */

const VOICES: { q: string; name: string; from: string }[] = [
  { q: 'When clients ask for a few new/extra features after all the work is done, and it just feels weird to ask for more money to do it. It puts us in such an awkward position. This app seems promising on that front.', name: 'Dhanya', from: 'SKCET' },
  { q: 'The readiness score and the ‘what is missing/vague’ feature is real nice, this helps me prevent from taking too long to give a quotation hopefully', name: 'Surjune', from: 'SKCAS' },
  { q: 'Very useful, I can get used to this. In fact with the suggestions I gave you being made, I can see myself using this regularly', name: 'Akshay', from: 'Jain' },
  { q: 'This could prove really useful, I might just start using this regularly tbh', name: 'Shivashylee', from: 'SKI' },
  { q: 'Why is this not a thing already?? This should be a browser extension, where it can just read and one-click reply for me', name: 'Ghosh', from: 'Jain' },
  { q: 'Sickkk, I really love the UI. Keep this hosted dude, I’ll need it!', name: 'Roger', from: 'SRM' },
];

function voicesSection(): string {
  const tints = ['pink', 'lime', 'sky', 'mustard', 'coral', 'cream'];
  return `<section class="blk voices" aria-labelledby="voices-h">
    <div class="blk-in wide">
      <h2 id="voices-h" class="mega light"><span class="rise">What people</span> <span class="rise">told us</span></h2>
      <p class="blk-lead voices-lead">Comments from six people who looked at Decision Map. Their own words, with spelling fixes only.</p>
      <ul class="voice-grid">
        ${VOICES.map(
          (v, i) => `<li class="reveal" style="--d:${(i % 3) * 90}ms"><figure class="voice t-${tints[i]}">
            <span class="voice-mark" aria-hidden="true">“</span>
            <blockquote><p>${esc(v.q)}</p></blockquote>
            <figcaption><b>${esc(v.name)}</b><span>${esc(v.from)}</span></figcaption>
          </figure></li>`,
        ).join('')}
      </ul>
    </div>
  </section>`;
}

/* ---------- the page ---------- */

export function viewLanding(inputText: string, editing: boolean, max: number): string {
  const paste = `<section class="blk blk-cream" id="paste-wrap">
    <div class="blk-in">
      ${editing ? '' : '<h2 class="mega sm"><span class="rise">Your turn.</span> <span class="rise">Paste a real request.</span></h2>'}
      <div class="paste sq-card reveal" id="paste">
        <label for="req" class="paste-label">${editing ? 'Edit the request' : 'The client’s request'}</label>
        <textarea id="req" maxlength="${max}" placeholder="For example: “Need a website for my salon, something modern, ASAP. People should be able to book.”">${esc(inputText)}</textarea>
        <div class="row between"><div class="row"><button class="btn primary big" data-act="review" ${inputText.trim() ? '' : 'disabled'}>Check the brief <span class="arrow">→</span></button>
        ${editing ? '<button class="btn" data-act="cancel-edit">Cancel</button>' : ''}</div>
        <span class="small muted mono" id="count">${inputText.length.toLocaleString('en-IN')} / 8,000</span></div>
        <p class="privacy small">Runs in your browser. Nothing is uploaded or stored anywhere else.</p>
      </div>
    </div>
  </section>`;
  if (editing) return `<main class="landing editing">${paste}</main>`;

  const tileArt = [
    // bakery: a cake
    `<svg viewBox="0 0 120 120"><rect x="22" y="62" width="76" height="36" fill="#fff8e6" stroke="#0c2119" stroke-width="4"/><rect x="30" y="38" width="60" height="24" fill="#f47a5c" stroke="#0c2119" stroke-width="4"/><path d="M60 20 v18" stroke="#0c2119" stroke-width="4"/><path d="M60 10 c6 6 4 10 0 10 c-4 0 -6 -4 0 -10z" fill="#f5b313" stroke="#0c2119" stroke-width="3"/><path d="M22 78 q9 8 19 0 q9 8 19 0 q9 8 19 0 q9 8 19 0" fill="none" stroke="#0c2119" stroke-width="4"/></svg>`,
    // one line: a speech bubble with three dots
    `<svg viewBox="0 0 120 120"><path d="M16 26 h88 v52 h-50 l-20 18 v-18 h-18z" fill="#fff8e6" stroke="#0c2119" stroke-width="4" stroke-linejoin="round"/><circle cx="40" cy="52" r="6" fill="#0c2119"/><circle cx="60" cy="52" r="6" fill="#0c2119"/><circle cx="80" cy="52" r="6" fill="#0c2119"/></svg>`,
    // salon: scissors
    `<svg viewBox="0 0 120 120"><circle cx="36" cy="84" r="14" fill="#fff8e6" stroke="#0c2119" stroke-width="4"/><circle cx="84" cy="84" r="14" fill="#fff8e6" stroke="#0c2119" stroke-width="4"/><path d="M46 74 L88 18 M74 74 L32 18" stroke="#0c2119" stroke-width="6" stroke-linecap="round"/><circle cx="60" cy="52" r="4" fill="#f5b313" stroke="#0c2119" stroke-width="3"/></svg>`,
    // fest app: a phone with a bell
    `<svg viewBox="0 0 120 120"><rect x="34" y="12" width="52" height="96" fill="#fff8e6" stroke="#0c2119" stroke-width="4"/><rect x="42" y="24" width="36" height="64" fill="#bcd8f5" stroke="#0c2119" stroke-width="3"/><path d="M60 38 c-9 0 -12 7 -12 16 v8 l-4 5 h32 l-4 -5 v-8 c0 -9 -3 -16 -12 -16z" fill="#f5b313" stroke="#0c2119" stroke-width="3" stroke-linejoin="round"/></svg>`,
    // café logo: a cup
    `<svg viewBox="0 0 120 120"><path d="M24 44 h60 v30 a30 30 0 0 1 -60 0z" fill="#fff8e6" stroke="#0c2119" stroke-width="4"/><path d="M84 52 h8 a12 12 0 0 1 0 24 h-10" fill="none" stroke="#0c2119" stroke-width="4"/><path d="M42 20 c-6 8 6 10 0 18 M58 18 c-6 8 6 10 0 18" fill="none" stroke="#0c2119" stroke-width="4" stroke-linecap="round"/></svg>`,
  ];
  const tileColors = ['pink', 'sky', 'coral', 'lime', 'mustard'];
  const tileSub = ['Checks a full request', 'Just one vague line', 'Short and urgent', 'Android and iOS app', 'Logo and cards'];

  return `<main class="landing">
    <section class="poster" id="top-hero">
      <h1 class="giant" aria-label="Decision Map">
        <span class="gw">${letters('DECISION', 0)}</span>
        <span class="gw">${letters('MAP', 8)}<span class="lt q" style="--i:11">?</span></span>
      </h1>
      ${heroArt()}
      <div class="poster-side">
        <p class="poster-lead">Don’t quote on a half-brief. Paste a client’s request and see which decisions are answered, which are vague and which are missing.</p>
        <p class="poster-sub">Free, runs in your browser, no sign-in.</p>
        <div class="poster-cta">
          <button class="btn primary big" data-sample="0">Try the bakery example <span class="arrow">→</span></button>
          <button class="btn big" data-act="focus-paste">Paste my own request</button>
        </div>
      </div>
    </section>

    <section class="scrub blk-forest" aria-label="Why a vague brief is a problem">
      <div class="scrub-in">
        <div class="phase"><p class="ph-lbl">The client writes</p><p class="ph-big morph">“Modern website, quickly.”</p></div>
        <div class="phase"><p class="ph-lbl">What it leaves open</p><p class="ph-big morph"><span class="count" data-count="12">0</span> decisions</p></div>
        <div class="phase"><p class="ph-lbl">What you need before a price</p><p class="ph-big morph">Answers, not guesses.</p></div>
      </div>
    </section>

    ${demoSection()}

    <section class="blk blk-forest tiles-blk chev-up" aria-labelledby="pick-h">
      <div class="blk-in wide">
        <h2 id="pick-h" class="mega light"><span class="rise">Pick a request</span> <span class="rise">to check</span></h2>
      </div>
      <ul class="sample-row">
        ${SAMPLES.map(
          (s, i) => `<li><button class="sample-tile t-${tileColors[i % tileColors.length]}" data-sample="${i}" style="--i:${i}">
            <span class="st-n mono">0${i + 1}</span>
            <span class="st-art">${tileArt[i % tileArt.length]}</span>
            <span class="st-t">${esc(s.title)}</span><span class="st-s">${tileSub[i] ?? ''}</span>
          </button></li>`,
        ).join('')}
      </ul>
    </section>

    ${paste}

    <section class="blk blk-sky chev" aria-labelledby="how-h">
      <div class="blk-in">
        <h2 id="how-h" class="mega"><span class="rise">Three steps,</span> <span class="rise">one brief</span></h2>
        <div class="how-grid">
          <ol class="how-steps">
            <li class="reveal"><span class="mono">01</span><h3>Check</h3><p>Every decision a project like this needs: answered, vague or missing, with the client’s own words as proof.</p></li>
            <li class="reveal"><span class="mono">02</span><h3>Ask</h3><p>The questions that change the price come first, plus a polite line for every risky phrase. Send on WhatsApp or email.</p></li>
            <li class="reveal"><span class="mono">03</span><h3>Quote</h3><p>Paste their reply. Each round makes a new version of the brief, until it says it’s safe to quote.</p></li>
          </ol>
          <div class="term reveal" aria-label="Example rounds for the bakery request">
            <p class="term-top mono"><i></i><i></i><i></i> bakery-brief</p>
            <p class="mono"><span class="pr">v1</span> 35% ready · must-knows still open</p>
            <p class="mono"><span class="pr">v2</span> 76% ready · 4 decisions changed</p>
            <p class="mono ok"><span class="pr">✓</span> +41 points from one reply</p>
          </div>
        </div>
      </div>
    </section>

    ${voicesSection()}
  </main>`;
}
