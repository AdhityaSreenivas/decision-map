# Decision Map

Decision Map checks a pasted project request against the decisions a project of that kind needs, quotes the client for everything it marks as confirmed, and asks only the questions that block the work. Each client answer turns gaps into confirmed lines, creates a new brief version and raises a readiness score, until the brief is ready to quote.

Built by team TechGeeks for the MeetAndHack 2026 hackathon (BuildX), final round, for the BriefReady problem statement.

## Use it

1. Paste one request, or tap a sample. Confirm the detected project type.
2. **Review**: the Decision Map grid shows every decision as Confirmed, Unclear or Missing. Confirmed and Unclear items show the client's exact words; vague words are underlined.
3. **Questions**: five to seven, blocking ones first, copied as one message.
4. **Brief**: built from Confirmed items only; every other field reads "To be confirmed". Values can be edited and are marked "edited by you".
5. **Clarify**: type each client answer under its question, or paste the client's whole numbered reply and let Decision Map place each part under its question (reply import). Then create the next version (v2, v3, …). Each version shows its readiness, what changed, answers that did not settle a decision, and whether any blocking decision is still open.
6. **Saved**: keep briefs in this browser and reopen them later.

## How it decides

- **Decision Maps** (`src/engine/maps.ts`): website, web app, mobile app, design or branding, content writing. 9 to 12 decisions each, each marked blocking (weight 2: it changes the price or the date) or not (weight 1).
- **Missing** is any decision on the map that nothing in the request settles. Same text, same gaps, every run.
- **Quote lock** (`quoteLock` in `src/engine/review.ts`): a quote is trusted only if it is an exact part of its source (the request or a recorded client answer) at the stated position.
- **Vague-word lexicon** (`src/engine/lexicon.ts`, 69 words and phrases): a quote that contains "modern", "ASAP", "around" and so on can never be Confirmed.
- **Readiness** = settled weight ÷ total weight. The brief is **Ready to quote** only when no blocking decision is open, whatever the percentage.

## Named improvements

1. **Reply import**: first version shipped (numbered replies are split and placed; anything without a number is shown, never guessed).
2. **Compare and export**: the version history lists what changed between versions, and the brief copies as Markdown. A side-by-side diff and PDF export are not built yet.
3. **Custom Decision Maps**: not built yet.

## Privacy

No accounts, no server, no analytics. Everything runs in the browser, and drafts and saved briefs stay in this browser's local storage until you clear them.

## Run locally

```bash
npm install
npm run dev
npm test        # Vitest: quote lock, maps, readiness, versions
npm run build
```

## Stack

TypeScript, Vite, no UI framework, Vitest. Static site on Vercel.

## Disclosure

We used AI coding assistants while planning and building. Every part was reviewed and tested by the team. Open-source tools are used under their licences.
