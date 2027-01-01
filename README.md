# Decision Map

**Don’t quote on a half-brief.** Decision Map tells a freelancer the moment a client's request has enough in it to send a price.

Paste a client's request. Decision Map:

1. **Checks it against a map** of everything a project like it needs settled (pages, features, budget, deadline, content and more), and marks each one *Answered*, *Vague* or *Not answered*, with the client's own words as proof.
2. **Gives a readiness score** in a ring: red, amber or green. It says “Not ready to quote yet” and names the must-know gaps, or “Ready to quote”.
3. **Warns about risky phrases** that often turn a fixed price into unpaid work (“like Swiggy”, “unlimited changes”, “my nephew will send the photos”), each with a polite line you can send.
4. **Writes the questions** that matter, must-know first, as one message for WhatsApp or email.
5. **Reads the client's reply.** Paste it as it came; numbered or not, each part goes to its question. You check every match. One click makes brief v2, and the ring shows how far readiness jumped.

Live: https://decision-map-seven.vercel.app · Built by team TechGeeks for MeetAndHack 2026 (BuildX), final round, BriefReady problem statement.

## Try it in 60 seconds

1. Open the app and tap **Bakery website**. The ring reads **35%, Not ready to quote yet**: pages, key features and budget are still open. The risk radar flags “My nephew will send” and gives a line to send.
2. Go to **Ask the client**. Seven questions, must-know first, with the risk line added. Copy, WhatsApp or email.
3. Go to **Add their reply** and paste: *“Thanks! We need Home, Menu, Order and Contact pages. A WhatsApp order form is enough, people pay at pickup. Our maximum budget is Rs 15,000. I already have a domain and hosting.”* Press **Match to questions**: four answers land under the right questions.
4. Press **Create brief v2**. The banner reads **readiness 35% → 76%**, and the ring turns green: **Ready to quote**.
5. Go to **Brief and export**: the brief, “To be confirmed” wherever nothing is agreed, with Print, Download .md, Email and Copy. Below it, **Compare versions** shows v1 and v2 side by side, and the round log lists exactly what changed.

## What makes it different

- **Readiness you can see.** One number and one colour answer the question every freelancer asks: can I quote yet?
- **Risk radar.** Eight kinds of risky phrase, each with the client's exact words, why it is risky, and a line to send.
- **Smart reply match.** Clients don't number their answers. Decision Map finds the sentence that answers each question, and you confirm it.
- **Rounds and compare.** Every reply makes a new brief version. Compare any two versions and undo a round.
- **Your own decisions.** Add anything your kind of work needs to the map, marked must-know or good-to-know.
- **Nothing guessed.** A vague answer (“something modern”) stays vague. Only answered items get a value in the brief.
- **Match confidence.** Every matched reply sentence is marked *settles it*, *check the wording* or *weak match*. Nothing is confirmed until you tick it, and you can correct any match.
- **Catches what changed.** “Not sure yet”, two different amounts or dates, “we don't need…”, and a bare “yes” to an either-or question stay unclear with the reason. Reply sentences that change an earlier answer or add something new are listed so you can use or drop them.
- **Readiness explained.** “How the % and ready to quote are worked out” shows each decision's points. Completeness and quote-readiness are separate: it is never ready while a must-know decision is open.
- **Deliverables and approval.** Each answered decision becomes a deliverable with “done when”, who does it, what it waits on and the due date. Record who approved a brief version; later changes are listed against it.
- **Reusable decisions, kept apart.** Your own decisions can be edited, kept for future requests of the same kind, or used once, and never leak into other project types.

## How it decides

- **Decision Maps** (`src/engine/maps.ts`): website, web app, mobile app, design or branding, content writing. 9 to 12 decisions each, each marked must-know (it changes the price or the date) or good to know.
- **Quote lock** (`src/engine/review.ts`): a quote counts only if it is an exact part of the request or a recorded client answer.
- **Vague-word list** (`src/engine/lexicon.ts`): a quote that contains “modern”, “ASAP”, “around” and similar stays vague.
- **Readiness** = answered weight ÷ total weight. *Ready to quote* only when no must-know decision is open, whatever the percentage.
- **Risk radar and reply match** (`src/engine/extras.ts`): rules, no AI.

## Privacy

No accounts, no server, no analytics, no AI service. Everything runs in the browser, and briefs stay in this browser's local storage. “Your data” (How it works page, or the footer link) explains what is kept and deletes all of it in two taps. Text in a request or reply is only quoted and matched against fixed word lists, so instructions hidden in it do nothing.

## Limits and what needs real-world testing

- Reply matching uses word lists and patterns, not language understanding. A sentence in the client's own words is marked “check the wording” rather than trusted.
- Hindi support covers sentence splitting, common vague words, budgets and dates with Hindi month names. Devanagari digits and free-form Hindi replies are not read yet.
- Decision weights and the “done when” wording are sensible defaults that need checking on real client replies.
- Approval is your own record, not a signature.

## Run locally

```bash
npm install
npm run dev
npm test        # 66 tests (Vitest): engine, negation and conflicts, reply matching, Hindi, deliverables, approval
npm run build
```

## Stack

TypeScript, Vite, no UI framework, Vitest. Static site on Vercel.

## Disclosure

We used AI coding assistants while planning and building. Every part was reviewed and tested by the team. Open-source tools are used under their licences.
